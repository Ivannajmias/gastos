// Junta el script y los parsers en un solo Codigo.js para pegar en el editor de Apps Script.
import { build } from 'esbuild';
import { copyFileSync } from 'node:fs';

const AQUI = new URL('.', import.meta.url);
const ruta = (relativa) => new URL(relativa, AQUI).pathname.replace(/^\/(\w:)/, '$1');

// Apps Script solo ve funciones declaradas arriba de todo: estas delegan en el paquete.
const FUNCIONES = { onOpen: 'onOpen', configurar: 'configurar', leerAhora: 'leerAhora', rearmarHojas: 'rearmarHojas', mostrarCodigo: 'mostrarCodigo', mostrarAtajo: 'mostrarAtajo', leerMailsProgramado: 'leerProgramado' };
const delegados = Object.entries(FUNCIONES).map(([global, interna]) => `function ${global}() { return Paquete.${interna}(); }`);
delegados.push('function doPost(e) { return Paquete.doPost(e); }');

await build({
  entryPoints: [ruta('src/main.ts')],
  outfile: ruta('dist/Codigo.js'),
  bundle: true,
  format: 'iife',
  globalName: 'Paquete',
  target: 'es2020',
  charset: 'utf8',
  footer: { js: delegados.join('\n') },
});
copyFileSync(ruta('appsscript.json'), ruta('dist/appsscript.json'));
console.log('Listo: apps-script/dist/Codigo.js y appsscript.json');
