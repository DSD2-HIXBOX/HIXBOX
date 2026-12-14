export const scenarioLinks=Object.freeze({earthquake:'https://dsd2-hixbox.github.io/HIXBOX-earthquake/'});
export function scenarioDestination(id){return Object.hasOwn(scenarioLinks,id)?scenarioLinks[id]:null;}
