// A picture bundled with the app is, to the code, the number Metro gives it.
declare module '*.png' {
  const source: number;
  export default source;
}
declare module '*.jpg' {
  const source: number;
  export default source;
}
