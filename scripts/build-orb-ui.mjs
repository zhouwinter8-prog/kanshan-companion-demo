import {build} from 'esbuild';
await build({entryPoints:['orb-ui.jsx'],bundle:true,format:'esm',minify:true,define:{'process.env.NODE_ENV':'"production"'},outfile:'assets/vendor/orb-ui.bundle.js',legalComments:'linked',target:['es2020']});
