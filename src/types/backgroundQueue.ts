export interface BackgroundNavTask {
  key: string;
  fn: () => Promise<void>;
}

export interface GlobalWithBackgroundNavQueue<T> {
  __backgroundNavQueue?: T;
}
