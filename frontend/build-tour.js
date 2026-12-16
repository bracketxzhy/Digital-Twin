import {build} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';

const read=async path=>(await readFile(path,'utf8')).replaceAll('\r\n','\n');
const bundle=await build({
  entryPoints:['tour.js'],write:false,bundle:true,format:'esm',target:'es2022',minify:true,
  legalComments:'none',metafile:true,
  plugins:[{name:'offline-tour',setup(ctx){
    ctx.onResolve({filter:/^\/vendor\/three\.module\.js$/},()=>({path:resolve('node_modules/three/build/three.module.js')}));
    ctx.onResolve({filter:/^\.\/(preferences|api|environment)\.js$/},()=>({path:resolve('tour-data.js')}));
  }}]
});
if(Object.keys(bundle.metafile.inputs).some(file=>/^(api|preferences)\.js$/.test(file))) throw Error('Live data adapter in static tour');
const main=(await read('index.html')).match(/<main[\s\S]*?<\/main>/)[0];
const styles=(await read('world.css'))+'\n'+(await read('tour.css'));
const page=(await read('tour.html'))
  .replace('<!-- APP -->',()=>main)
  .replace('<!-- STYLES -->',()=>'<style>'+styles+'</style>');
function assemble(page,code,license){
  return page.replace('<!-- SCRIPT -->',()=>`<!-- ${license} -->\n<script type="module">${code.replace(/<\/script/gi,'<\\/script')}</script>`);
}
await writeFile('../docs/index.html',assemble(page,bundle.outputFiles[0].text.replace(/[ \t]+$/gm,''),await read('node_modules/three/LICENSE')));
