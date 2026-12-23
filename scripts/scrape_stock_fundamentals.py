import sys
import json
import urllib.request
import re
import requests
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

def get_groww_stock_slug(symbol):
    clean_sym = symbol.replace('.NS', '').replace('.BO', '').replace('.BSE', '').replace('.NSE', '').strip().upper()
    
    # Try searching on Groww entity API
    search_url = f"https://groww.in/v1/api/search/v1/entity?app=false&entity_type=stocks&page=0&q={clean_sym}&size=5"
    headers = {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    }
    
    try:
        req = urllib.request.Request(search_url, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode('utf-8'))
            results = data.get('content', [])
            for r in results:
                nse_code = r.get('nse_scrip_code') or ''
                bse_code = r.get('bse_scrip_code') or ''
                sid = r.get('id')
                if clean_sym.lower() in [nse_code.lower(), bse_code.lower(), sid.lower()]:
                    return sid
            if results and results[0].get('id'):
                return results[0]['id']
    except Exception as e:
        sys.stderr.write(f"Search API error: {e}\n")
        
    return clean_sym.lower()

def calculate_growth_from_statements(financial_statement):
    growth = {
        "revenueGrowth1Y": "--",
        "revenueGrowth3Y": "--",
        "profitGrowth1Y": "--",
        "profitGrowth3Y": "--"
    }
    if not financial_statement:
        return growth
        
    statements = financial_statement.get('CONSOLIDATED') or financial_statement.get('STANDALONE') or []
    for item in statements:
        title = (item.get('title') or '').lower()
        yearly = item.get('yearly') or {}
        quarterly = item.get('quarterly') or {}
        years = sorted([int(y) for y in yearly.keys() if str(y).isdigit()])
        
        # 1Y YoY Growth
        yoy_1y = None
        if len(years) >= 2:
            latest_val = yearly.get(str(years[-1]))
            prev_val = yearly.get(str(years[-2]))
            if latest_val is not None and prev_val is not None and prev_val != 0:
                yoy_1y = ((latest_val - prev_val) / abs(prev_val)) * 100
        elif len(quarterly) >= 5:
            q_keys = list(quarterly.keys())
            latest_q = quarterly[q_keys[-1]]
            prev_q_yr = quarterly[q_keys[-5]]
            if latest_q is not None and prev_q_yr is not None and prev_q_yr != 0:
                yoy_1y = ((latest_q - prev_q_yr) / abs(prev_q_yr)) * 100

        # 3Y CAGR
        cagr_3y = None
        if len(years) >= 4:
            latest_val = yearly.get(str(years[-1]))
            base_val = yearly.get(str(years[-4]))
            if latest_val is not None and base_val is not None and base_val > 0 and latest_val > 0:
                cagr_3y = ((latest_val / base_val) ** (1/3) - 1) * 100

        if 'revenue' in title:
            if yoy_1y is not None:
                growth['revenueGrowth1Y'] = f"{yoy_1y:+.1f}%"
            if cagr_3y is not None:
                growth['revenueGrowth3Y'] = f"{cagr_3y:+.1f}%"
        elif 'profit' in title or 'net income' in title:
            if yoy_1y is not None:
                growth['profitGrowth1Y'] = f"{yoy_1y:+.1f}%"
            if cagr_3y is not None:
                growth['profitGrowth3Y'] = f"{cagr_3y:+.1f}%"

    return growth


def parse_screener_num(val_str):
    if not val_str or val_str.strip() in ('', '--', '-'):
        return None
    cleaned = re.sub(r'[^\d.-]', '', val_str.replace(',', ''))
    if not cleaned or cleaned in ('-', '.', '-.'):
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def fetch_screener_ebitda(symbol):
    """Fetch EBITDA (Operating Profit TTM), OPM %, EBITDA growth, and ROCE from Screener.in.

    Fail-soft: returns None values on network/parse issues or for banks/NBFCs
    (detected when the P&L table exposes 'Financing Profit' without 'Operating Profit').
    """
    empty = {
        "ebitdaTtm": None,
        "ebitdaMargin": None,
        "ebitdaGrowth1Y": None,
        "ebitdaGrowth3Y": None,
        "roce": None,
    }
    clean_sym = symbol.replace('.NS', '').replace('.BO', '').replace('.BSE', '').replace('.NSE', '').strip().upper()
    headers = {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
    }

    soup = None
    for suffix in ('consolidated/', ''):
        url = f"https://www.screener.in/company/{clean_sym}/{suffix}"
        try:
            resp = requests.get(url, headers=headers, timeout=12)
            if resp.status_code != 200:
                continue
            candidate = BeautifulSoup(resp.text, 'lxml')
            if candidate.select_one('#profit-loss table tbody tr'):
                soup = candidate
                break
        except Exception as e:
            sys.stderr.write(f"Screener.in fetch warning ({url}): {e}\n")

    if soup is None:
        return empty

    result = dict(empty)

    # Top ratios: ROCE %
    for li in soup.select('#top-ratios li'):
        name_el = li.select_one('.name')
        val_el = li.select_one('.value')
        if not name_el or not val_el:
            continue
        if name_el.get_text(' ', strip=True).lower() == 'roce':
            result['roce'] = parse_screener_num(val_el.get_text(' ', strip=True))
            break

    pl_section = soup.select_one('#profit-loss')
    if not pl_section:
        return result

    col_headers = [th.get_text(' ', strip=True) for th in pl_section.select('table thead th')]
    if len(col_headers) > 1:
        col_headers = col_headers[1:]

    pl_rows = {}
    for tr in pl_section.select('table tbody tr'):
        tds = [td.get_text(' ', strip=True) for td in tr.select('td')]
        if len(tds) < 2:
            continue
        label = re.sub(r'\s*\+\s*$', '', tds[0]).strip().lower()
        pl_rows[label] = tds[1:]

    # Bank / NBFC guard: banks report Financing Profit rather than Operating Profit
    if 'financing profit' in pl_rows and 'operating profit' not in pl_rows:
        return result

    op_row = pl_rows.get('operating profit')
    if not op_row:
        return result

    sales_row = pl_rows.get('sales') or pl_rows.get('revenue') or []
    opm_row = pl_rows.get('opm %') or []

    # Map column index -> (header, op_val)
    annual_vals = []
    ttm_idx = None
    for idx, hdr in enumerate(col_headers):
        val = parse_screener_num(op_row[idx]) if idx < len(op_row) else None
        if hdr.strip().upper() == 'TTM':
            ttm_idx = idx
        elif re.search(r'\b20\d{2}\b', hdr) and val is not None:
            annual_vals.append((hdr, val))

    # TTM EBITDA (fallback to latest annual if TTM column missing)
    pick_idx = ttm_idx if (ttm_idx is not None and ttm_idx < len(op_row) and parse_screener_num(op_row[ttm_idx]) is not None) else (len(op_row) - 1)
    ebitda_ttm = parse_screener_num(op_row[pick_idx]) if pick_idx >= 0 else None
    result['ebitdaTtm'] = round(ebitda_ttm, 2) if ebitda_ttm is not None else None

    # EBITDA Margin (prefer precise Operating Profit / Sales * 100 over rounded integer OPM %)
    sales_val = parse_screener_num(sales_row[pick_idx]) if (0 <= pick_idx < len(sales_row)) else None
    if ebitda_ttm is not None and sales_val is not None and sales_val > 0:
        result['ebitdaMargin'] = round((ebitda_ttm / sales_val) * 100, 2)
    elif 0 <= pick_idx < len(opm_row):
        opm_val = parse_screener_num(opm_row[pick_idx])
        result['ebitdaMargin'] = round(opm_val, 2) if opm_val is not None else None

    # 1Y YoY Growth (latest annual vs previous annual, excluding TTM)
    if len(annual_vals) >= 2:
        latest_val = annual_vals[-1][1]
        prev_val = annual_vals[-2][1]
        if prev_val != 0:
            yoy_1y = ((latest_val - prev_val) / abs(prev_val)) * 100
            result['ebitdaGrowth1Y'] = f"{yoy_1y:+.1f}%"

    # 3Y CAGR
    if len(annual_vals) >= 4:
        latest_val = annual_vals[-1][1]
        base_val = annual_vals[-4][1]
        if base_val > 0 and latest_val > 0:
            cagr_3y = ((latest_val / base_val) ** (1 / 3) - 1) * 100
            result['ebitdaGrowth3Y'] = f"{cagr_3y:+.1f}%"

    return result

def scrape_stock_data(symbol):
    slug = get_groww_stock_slug(symbol)
    url = f"https://groww.in/stocks/{slug}"
    sys.stderr.write(f"Scraping Groww stock URL: {url}\n")
    
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(headless=True)
        except Exception as launch_err:
            sys.stderr.write(f"Default Chromium launch failed ({launch_err}); falling back to system Chrome...\n")
            browser = p.chromium.launch(headless=True, channel="chrome")
        page = browser.new_page(
            user_agent='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
        )
        page.goto(url, wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(2000)
        
        extracted = page.evaluate('''() => {
            const nextScript = document.getElementById('__NEXT_DATA__');
            if (!nextScript) return null;
            try {
                const data = JSON.parse(nextScript.innerText);
                const props = data.props?.pageProps;
                return {
                    header: props?.stockData?.header,
                    fundamentals: props?.stockData?.fundamentals,
                    details: props?.stockData?.details,
                    priceData: props?.stockData?.priceData,
                    financialStatementV2: props?.stockData?.financialStatementV2,
                    financialStatement: props?.stockData?.financialStatement,
                    shareHoldingPattern: props?.stockData?.shareHoldingPattern,
                };
            } catch(e) {
                return null;
            }
        }''')
        
        browser.close()
        
        if not extracted:
            sys.stderr.write("Failed to extract __NEXT_DATA__ from Groww\n")
            return None
            
        header = extracted.get('header') or {}
        details = extracted.get('details') or {}
        fundamentals_list = extracted.get('fundamentals') or []
        price_data = extracted.get('priceData') or {}
        stmt_v2 = extracted.get('financialStatementV2') or extracted.get('financialStatement') or {}
        shareholding_raw = extracted.get('shareHoldingPattern') or {}
        
        # Map fundamentals list into key-value map
        f_map = {}
        for f in fundamentals_list:
            name = (f.get('name') or '').strip().lower()
            val = (f.get('value') or '').strip()
            f_map[name] = val
            
        def parse_num(val_str):
            if not val_str or val_str == '--':
                return None
            cleaned = re.sub(r'[^\d.-]', '', val_str)
            try:
                return float(cleaned)
            except ValueError:
                return None
                
        # Parse 10 Fundamentals
        market_cap_str = f_map.get('market cap') or f_map.get('mkt cap') or None
        pe_ratio = parse_num(f_map.get('p/e ratio(ttm)') or f_map.get('p/e ratio') or f_map.get('pe'))
        pb_ratio = parse_num(f_map.get('p/b ratio') or f_map.get('pb ratio') or f_map.get('pb'))
        industry_pe = parse_num(f_map.get('industry p/e') or f_map.get('industry pe'))
        debt_to_equity = parse_num(f_map.get('debt to equity'))
        roe = parse_num(f_map.get('roe'))
        eps = parse_num(f_map.get('eps(ttm)') or f_map.get('eps'))
        div_yield = parse_num(f_map.get('dividend yield') or f_map.get('div yield'))
        book_value = parse_num(f_map.get('book value'))
        face_value = parse_num(f_map.get('face value'))
        
        # Financial Growth
        growth = calculate_growth_from_statements(stmt_v2)

        # EBITDA & ROCE enrichment from Screener.in (fail-soft)
        screener_metrics = fetch_screener_ebitda(symbol)
        
        # Price Range
        nse_p = price_data.get('nse') or price_data.get('bse') or {}
        year_high = nse_p.get('yearHighPrice')
        year_low = nse_p.get('yearLowPrice')
        
        # Shareholding Pattern
        latest_sh = None
        if shareholding_raw:
            latest_quarter = list(shareholding_raw.keys())[0] if shareholding_raw else None
            if latest_quarter:
                q_data = shareholding_raw[latest_quarter]
                promoter_pct = q_data.get('promoters', {}).get('individual', {}).get('percent', 0) or q_data.get('promoters', {}).get('percent', 0)
                fii_pct = q_data.get('foreignInstitutions', {}).get('percent', 0)
                mf_pct = q_data.get('mutualFunds', {}).get('percent', 0)
                other_dii = q_data.get('otherDomesticInstitutions', {}).get('insurance', {}).get('percent', 0)
                dii_pct = mf_pct + other_dii
                retail_pct = q_data.get('retailAndOthers', {}).get('percent', 0)
                
                latest_sh = {
                    "quarter": latest_quarter,
                    "promoters": round(promoter_pct, 2),
                    "fii": round(fii_pct, 2),
                    "dii": round(dii_pct, 2),
                    "retail": round(retail_pct, 2),
                }

        result = {
            "symbol": symbol,
            "searchId": slug,
            "displayName": header.get('displayName') or header.get('shortName') or symbol,
            "industryName": header.get('industryName') or "General",
            "logoUrl": header.get('logoUrl'),
            "foundedYear": details.get('foundedYear'),
            "managingDirector": details.get('managingDirector') or details.get('ceo'),
            "businessSummary": details.get('businessSummary'),
            "marketCap": market_cap_str,
            "peRatio": pe_ratio,
            "pbRatio": pb_ratio,
            "industryPe": industry_pe,
            "debtToEquity": debt_to_equity,
            "roe": roe,
            "eps": eps,
            "dividendYield": div_yield,
            "bookValue": book_value,
            "faceValue": face_value,
            "revenueGrowth1Y": growth['revenueGrowth1Y'],
            "revenueGrowth3Y": growth['revenueGrowth3Y'],
            "profitGrowth1Y": growth['profitGrowth1Y'],
            "profitGrowth3Y": growth['profitGrowth3Y'],
            "ebitdaTtm": screener_metrics['ebitdaTtm'],
            "ebitdaMargin": screener_metrics['ebitdaMargin'],
            "ebitdaGrowth1Y": screener_metrics['ebitdaGrowth1Y'],
            "ebitdaGrowth3Y": screener_metrics['ebitdaGrowth3Y'],
            "roce": screener_metrics['roce'],
            "yearHigh": year_high,
            "yearLow": year_low,
            "shareholding": latest_sh,
            "shareholdingData": json.dumps(latest_sh) if latest_sh else None,
        }
        return result

if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.stderr.write("Usage: python3 scrape_stock_fundamentals.py <SYMBOL>\n")
        sys.exit(1)
        
    sym = sys.argv[1]
    res = scrape_stock_data(sym)
    if res:
        print(json.dumps(res, indent=2))
        sys.exit(0)
    else:
        sys.exit(1)
