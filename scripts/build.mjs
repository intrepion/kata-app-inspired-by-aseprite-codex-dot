import {mkdir,cp,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist/src',{recursive:true});
for (const p of ['index.html','styles.css','favicon.svg','src/app.js','src/demo.js','src/model.js']) await cp(p,`dist/${p}`,{recursive:true});
console.log('Built static app in dist/');
