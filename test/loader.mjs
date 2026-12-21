import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
const root = fileURLToPath(new URL("../", import.meta.url));
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const base = root + "src/" + specifier.slice(2);
    const file = [base, base + ".ts", base + ".tsx"].find(
      (path) => fs.existsSync(path) && fs.statSync(path).isFile(),
    );
    if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
export async function load(url, context, nextLoad) {
  if (/\.tsx?$/.test(url)) {
    const source = fs
      .readFileSync(fileURLToPath(url), "utf8")
      .replaceAll("import.meta.env", '{ VITE_API_URL: "https://api.test/" }');
    return {
      format: "module",
      source: ts.transpileModule(source, {
        fileName: fileURLToPath(url),
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
        },
      }).outputText,
      shortCircuit: true,
    };
  }
  return nextLoad(url, context);
}
