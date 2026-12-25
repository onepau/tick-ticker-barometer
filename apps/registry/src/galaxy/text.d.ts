/** *.js.txt files are browser code, bundled as plain text and served as they are. */
declare module "*.js.txt" {
  const text: string;
  export default text;
}
