const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'index.html');
const content = fs.readFileSync(filePath, 'utf8');

const styleRegex = /<style>([\s\S]*?)<\/style>/;
const scriptRegex = /<script>([\s\S]*?)<\/script>/;

const styleMatch = content.match(styleRegex);
if (styleMatch) {
    fs.writeFileSync(path.join(__dirname, 'css', 'main.css'), styleMatch[1].trim());
}

const scriptMatch = content.match(scriptRegex);
if (scriptMatch) {
    fs.writeFileSync(path.join(__dirname, 'js', 'main.js'), scriptMatch[1].trim());
}

let newHtml = content.replace(styleRegex, '<link rel="stylesheet" href="/css/main.css">\n    <link rel="stylesheet" href="/css/features.css">');
newHtml = newHtml.replace(scriptRegex, '<script type="module" src="/js/app.js"></script>\n    <script src="/js/features.js"></script>');

fs.writeFileSync(path.join(__dirname, 'index.html'), newHtml);
console.log('Extraction complete');
