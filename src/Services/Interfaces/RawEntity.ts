export interface RawEntity {
  id: string;
  key: string;
  type: string;
  size: number;
  color: string;
  strokeColor: string;
  backgroundColor: string;
  label: string;
  imagePath: string;
  attributes: {};
}

export interface Dimension {
    width: number,
    height: number,
    length: number,
}