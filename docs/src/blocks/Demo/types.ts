export interface DemoFile {
  /**
   * Absolute path to the file.
   */
  path: string;
  /**
   * Base name of the file.
   */
  name: string;
  /**
   * Content of the file.
   */
  content: string;
  /**
   * Type of the file.
   */
  type: string;
}
