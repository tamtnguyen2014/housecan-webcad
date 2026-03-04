const resolve = require('@rollup/plugin-node-resolve');
const commonjs = require('@rollup/plugin-commonjs');
const typescript = require('@rollup/plugin-typescript');
const { dts } = require('rollup-plugin-dts');

// Plugin để loại bỏ console.log với balanced parentheses matching
const stripConsole = () => ({
  name: 'strip-console',
  transform(code, id) {
    if (id.endsWith('.ts') || id.endsWith('.tsx') || id.endsWith('.js') || id.endsWith('.jsx')) {
      let newCode = code;
      
      // Hàm helper để match balanced parentheses
      const findBalancedParens = (str, startPos) => {
        let depth = 0;
        let pos = startPos;
        let inString = false;
        let stringChar = null;
        let escaped = false;
        
        while (pos < str.length) {
          const char = str[pos];
          
          if (escaped) {
            escaped = false;
            pos++;
            continue;
          }
          
          if (char === '\\') {
            escaped = true;
            pos++;
            continue;
          }
          
          if (!inString && (char === '"' || char === "'" || char === '`')) {
            inString = true;
            stringChar = char;
          } else if (inString && char === stringChar) {
            inString = false;
            stringChar = null;
          } else if (!inString) {
            if (char === '(') {
              depth++;
            } else if (char === ')') {
              depth--;
              if (depth === 0) {
                return pos;
              }
            }
          }
          
          pos++;
        }
        
        return -1;
      };
      
      // Tìm và loại bỏ console.log với balanced parentheses
      const consolePattern = /console\.(log|debug|info|warn|error)\s*\(/g;
      let match;
      const replacements = [];
      
      while ((match = consolePattern.exec(newCode)) !== null) {
        const start = match.index;
        const end = findBalancedParens(newCode, match.index + match[0].length - 1);
        
        if (end !== -1) {
          // Kiểm tra xem có semicolon sau không
          let semicolonPos = end + 1;
          while (semicolonPos < newCode.length && /\s/.test(newCode[semicolonPos])) {
            semicolonPos++;
          }
          
          const hasSemicolon = newCode[semicolonPos] === ';';
          const removeEnd = hasSemicolon ? semicolonPos + 1 : end + 1;
          
          // Kiểm tra xem có phải là một statement riêng biệt không
          const before = newCode.substring(Math.max(0, start - 50), start);
          const after = newCode.substring(removeEnd, Math.min(newCode.length, removeEnd + 10));
          
          // Chỉ loại bỏ nếu là statement riêng biệt (không nằm trong expression)
          if (/^[\s;]*$/.test(before.slice(-1)) || /^[\s;]*$/.test(after[0])) {
            replacements.push({ start, end: removeEnd });
          }
        }
      }
      
      // Áp dụng replacements từ cuối lên đầu để không ảnh hưởng đến indices
      for (let i = replacements.length - 1; i >= 0; i--) {
        const { start, end } = replacements[i];
        newCode = newCode.substring(0, start) + newCode.substring(end);
      }
      
      // Loại bỏ các dòng trống thừa (tối đa 2 dòng trống liên tiếp)
      newCode = newCode.replace(/\n\s*\n\s*\n+/g, '\n\n');
      
      return {
        code: newCode,
        map: null,
      };
    }
  },
});

const packageJson = require('./package.json');

module.exports = [
  {
    input: 'src/index.ts',
    output: [
      {
        file: packageJson.main,
        format: 'cjs',
        sourcemap: true,
        inlineDynamicImports: true,
      },
      {
        file: packageJson.module,
        format: 'esm',
        sourcemap: true,
        inlineDynamicImports: true,
      },
    ],
    plugins: [
      resolve({
        browser: true,
      }),
      commonjs(),
      typescript({
        tsconfig: './tsconfig.json',
        declaration: true,
        declarationMap: true,
        outDir: './dist',
        rootDir: './src',
      }),
      stripConsole(),
    ],
    external: ['konva', 'three', 'canvas'],
    onwarn: () => {},
    logLevel: 'silent',
  },
  {
    input: 'dist/index.d.ts',
    output: [{ file: 'dist/index.d.ts', format: 'esm' }],
    plugins: [dts()],
    external: [/\.css$/],
    onwarn: () => {},
    logLevel: 'silent',
  },
];
