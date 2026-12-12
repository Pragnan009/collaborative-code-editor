export const STARTER_CODE = {
  javascript: `// JavaScript Starter
function greet(name) {
  return \`Hello, \${name}!\`;
}

console.log(greet("CollabCode"));
`,

  typescript: `// TypeScript Starter
function greet(name: string): string {
  return \`Hello, \${name}!\`;
}

console.log(greet("CollabCode"));
`,

  python: `# Python Starter
def greet(name: str) -> str:
    return f"Hello, {name}!"

print(greet("CollabCode"))
`,

  c: `// C Starter
#include <stdio.h>

int main(void) {
    printf("Hello, CollabCode!\\n");
    return 0;
}
`,

  cpp: `// C++ Starter
#include <iostream>

int main() {
    std::cout << "Hello, CollabCode!" << std::endl;
    return 0;
}
`,

  html: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>CollabCode</title>
  </head>
  <body>
    <h1>Hello, CollabCode!</h1>
  </body>
</html>
`,

  css: `/* CSS Starter */
body {
  margin: 0;
  font-family: system-ui, sans-serif;
  background: #0d1117;
  color: #e6edf3;
}
`,

  json: `{
  "app": "CollabCode",
  "version": "1.0.0",
  "collaborative": true
}
`,
};