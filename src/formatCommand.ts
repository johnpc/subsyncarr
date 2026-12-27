/** Renders a command for logs and error messages. Display only: it is not escaped and must never be run by a shell. */
export function formatCommand(executable: string, args: string[]): string {
  return [executable, ...args.map((arg) => (arg.startsWith('-') ? arg : `"${arg}"`))].join(' ');
}
