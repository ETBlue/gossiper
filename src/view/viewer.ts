/** Who is looking. In this plan the viewer is always the reader, in one version. */
export type Viewer = {
  versionId: string
  /**
   * Index of the last step the reader has read.
   * 'all' is the reader with no limit ("show everything"). It is still one version.
   */
  limit: number | 'all'
}
