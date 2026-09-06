import { getWorkstationNews } from './lib/news/workstation.ts';
async function run() {
  const result = await getWorkstationNews(['GC=F']);
  console.log(JSON.stringify(result, null, 2));
}
run();
