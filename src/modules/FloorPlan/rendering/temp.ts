export function multiplyMatrixAndVectors(matrix:number[][], vectors: number[][]) {
  return vectors.map(vector => {
    const [x, y] = vector; 
    const newX = matrix[0][0] * x + matrix[0][1] * y;
    const newY = matrix[1][0] * x + matrix[1][1] * y;
    
    return [newX, newY];
  });
}