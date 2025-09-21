export interface ExportConfigType {
  readonly width: number;
  readonly height: number;
  readonly backgroundColor: string;
  readonly borderRadius: number;
  readonly borderColor: string;
  readonly borderWidth: number;
}

export const ExportConfig: ExportConfigType = {
  width: 1000,
  height: 1000,
  backgroundColor: '#fff',
  borderRadius: 10,
  borderColor: '#000',
  borderWidth: 1,
};
