const {mkdtempSync,copyFileSync,cpSync,realpathSync,readFileSync,writeFileSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');const {resolve,join,dirname,basename,delimiter}=require('node:path');
const {execFileSync,fork}=require('node:child_process');
const root=resolve(__dirname,'..','..'), work=mkdtempSync(join(tmpdir(),'pixel-loom-coverage-'));
const pins=['typescript','istanbul-lib-instrument','istanbul-lib-coverage'].map(p=>dirname(dirname(require.resolve(p+'/package.json'))));
const env={...process.env,NODE_PATH:[...new Set(pins)].join(delimiter)};
const browser=process.argv.includes('--browser');
async function runBrowser(cwd, output) {
 const preload=join(work,'browser-preload.cjs');
 writeFileSync(preload,"const S=require('node:http').Server;const listen=S.prototype.listen;S.prototype.listen=function(...a){this.once('listening',()=>process.send(this.address().port));return listen.apply(this,a)};");
 const child=fork('server.mjs',[],{cwd,execArgv:['--require',preload],stdio:['ignore','ignore','inherit','ipc'],env:{...env,PORT:'0'}});
 try {
  const port=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Preview startup timed out')),5000);
   child.once('message',v=>{clearTimeout(timer);resolve(v)});
   child.once('error',err=>{clearTimeout(timer);reject(err)});
  });
  execFileSync(process.execPath,[join(__dirname,'browser-check.cjs'),String(port),...(output?[output]:[])],{cwd,env:{...env,PIXEL_LOOM_BROWSER_TOOLS:process.env.PIXEL_LOOM_BROWSER_TOOLS||join(__dirname,'browser-tools')},stdio:'inherit',timeout:30000});
 } finally {child.kill();}
}
(async()=>{
try {
 for (const f of ['index.html','package.json','styles.css','favicon.svg','server.mjs'])copyFileSync(join(root,f),join(work,f));
 for (const d of ['src','tests'])cpSync(join(root,d),join(work,d),{recursive:true});
 for (const f of ['make-stage.cjs','app-check.mjs','merge-report.cjs'])copyFileSync(join(__dirname,f),join(work,f));
 const run=(args)=>execFileSync(process.execPath,args,{cwd:work,env,stdio:'inherit'});
 run(['make-stage.cjs']);run(['--test','stage/tests/model.test.mjs']);run(['--test','app-check.mjs']);
 if(browser){
  for(const f of ['index.html','styles.css','favicon.svg'])copyFileSync(join(work,f),join(work,'stage',f));
  await runBrowser(work);await runBrowser(join(work,'stage'),join(work,'stage','browser.json'));
 }
 run(['merge-report.cjs']);
 const report=readFileSync(join(work,'stage','report.json'),'utf8');
 process.stdout.write(report);writeFileSync(join(__dirname,'coverage-report.json'),report);
} finally {const dir=realpathSync(work);if(dirname(dir)!==realpathSync(tmpdir())||!basename(dir).startsWith('pixel-loom-coverage-'))throw Error('Unexpected temporary workspace');rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
