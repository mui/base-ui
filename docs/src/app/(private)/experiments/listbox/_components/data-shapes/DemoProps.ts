/** What the experiment's settings control in a demo. */
export interface DemoProps {
  multiple: boolean;
  value: string | string[] | null;
  onValueChange: (value: string | string[] | null) => void;
}
