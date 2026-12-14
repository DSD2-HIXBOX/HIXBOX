import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const lobby=fileURLToPath(new URL('../',import.meta.url));
const run=spawnSync('npm',['run','build'],{cwd:lobby,stdio:'inherit'});
if(run.error)throw run.error;if(run.status!==0)process.exit(run.status??1);
// Publish only main-page/dist. Disaster simulations are separate public sites.
