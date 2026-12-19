const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const file='space-openai-6.0-astra-ultra.html',s=fs.readFileSync(file,'utf8');let parsed=0;
for(const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){if(m[1].includes('earthMapData'))continue;new vm.Script(m[2]);parsed++;}
const mapping={nbodyEngineSource:'output/playwright/space-astra-nbody-engine-source.js',impactPlannerSource:'output/playwright/space-astra-impact-planner-source.js',climateModelSource:'output/playwright/space-astra-climate-model-source.js'},matching={};
for(const [id,path] of Object.entries(mapping)){const inline=s.match(new RegExp('<script[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)<\\/script>'))[1];matching[id]=inline.trim()===fs.readFileSync(path,'utf8').trim();}
for(const path of ['output/playwright/space-astra-stream-adapter-source.js','output/playwright/space-astra-encounter-outcome-ui-source.js','output/playwright/space-astra-climate-bridge-source.js','output/playwright/space-astra-climate-ui-source.js','output/playwright/space-astra-climate-ui-styles.css'])matching[path]=s.includes(fs.readFileSync(path,'utf8'));
const ids=[...s.matchAll(/\bid="([^"\s]+)"/g)].map(m=>m[1]),refs=[...new Set([...s.matchAll(/\$\("([^"]+)"\)/g)].map(m=>m[1]))],unresolved=refs.filter(id=>!ids.includes(id));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const report={file,sha256:sha(file),parsedScripts:parsed,matching,uniqueIds:new Set(ids).size,literalDOMRefs:refs.length,unresolved,originalSHA256:sha('space-openai-5.6-sol-ultra.html'),engineSHA256:sha(mapping.nbodyEngineSource),plannerSHA256:sha(mapping.impactPlannerSource),climateModelSHA256:sha(mapping.climateModelSource)};
if(Object.values(matching).some(v=>!v)||ids.length!==new Set(ids).size||unresolved.length||report.originalSHA256!=='0411406054c0dbf092acdad12011dc3ba8ede968aa80ea917061fec17f30ce3e')throw new Error(JSON.stringify(report));
fs.writeFileSync('output/playwright/space-astra-climate-static-report.json',JSON.stringify(report,null,2)+'\n');console.log(report);
