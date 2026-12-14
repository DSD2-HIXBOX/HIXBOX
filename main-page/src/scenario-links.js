export const scenarioLinks=Object.freeze({earthquake:'https://jinseulgi.github.io/HIXBOX-earthquake/'});
export function scenarioDestination(id){return Object.hasOwn(scenarioLinks,id)?scenarioLinks[id]:null;}
