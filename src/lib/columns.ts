// Balance the vertical text and keep punctuation with the preceding character.
export function explanationColumns(text: string) {
  const rest = Array.from(text);
  const columns: string[] = [];
  for (let count = Math.ceil(rest.length / 9); count > 0; count--) {
    let width = Math.ceil(rest.length / count);
    if (count > 1) {
      if ("（「【".includes(rest[width - 1])) width--;
      while (rest[width] && "。、）」】".includes(rest[width])) width++;
    }
    columns.push(rest.splice(0, width).join(""));
  }
  return columns;
}
