// 로컬 실행용: 화면 파일과 api/ 함수를 127.0.0.1에서 함께 띄운다.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const envFile = path.join(root, ".env.local");
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
// api/ 와 ui/ 는 폴더에서 읽어, 업스트림에 파일이 늘어도 고치지 않게 한다.
const apis = Object.fromEntries(fs.readdirSync(path.join(root, "api")).filter((file) => file.endsWith(".js"))
  .map((file) => ["/api/" + path.basename(file, ".js"), require(path.join(root, "api", file))]));
const types = {".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript; charset=utf-8"};
const files = ["/index.html", "/style.css", "/script.js",
  ...fs.readdirSync(path.join(root, "ui")).filter((file) => /\.(js|css)$/.test(file)).map((file) => "/ui/" + file)];
const csp = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"))).headers[0].headers.at(-1).value;
const port = 4173;

http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const api = apis[url.pathname];
  if (api) {
    let raw = "";
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      req.query = Object.fromEntries(url.searchParams);
      try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = undefined; }
      res.status = (code) => { res.statusCode = code; return res; };
      res.json = (body) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(body)); };
      api(req, res);
    });
    return;
  }
  const name = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!files.includes(name)) return res.writeHead(404).end();
  res.writeHead(200, {"Content-Type": types[path.extname(name)], "Content-Security-Policy": csp});
  res.end(fs.readFileSync(path.join(root, name)));
}).listen(port, "127.0.0.1", () => console.log("ready http://127.0.0.1:" + port));
