import {build} from 'esbuild';
await build({entryPoints:['public/avatar-entry.mjs'],outfile:'public/avatar-view.js',bundle:true,format:'esm',target:'es2022',minify:true,legalComments:'eof'});
