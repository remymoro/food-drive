/** Port: the centers that the association knows. They belong to another context. */
export interface Centers {
  exists(centerId: string): Promise<boolean>;
}
