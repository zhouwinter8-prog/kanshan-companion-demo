import {createModelConfig,publicModelConfig,workbenchCatalog} from './model-config.mjs';
const config=createModelConfig();
try{
  const catalog=await workbenchCatalog(config);
  console.log(JSON.stringify({ok:true,service:publicModelConfig(config),...catalog}));
  if(!catalog.selectedAvailable)process.exitCode=1;
}catch(error){console.log(JSON.stringify({ok:false,service:publicModelConfig(config),error:error.message}));process.exitCode=1;}
