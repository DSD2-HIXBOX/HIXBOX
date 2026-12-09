import { defineConfig, mergeConfig } from 'vite';
import schoolConfig from '../../vite.pages.config.js';

export default defineConfig(mergeConfig(schoolConfig, {
  plugins: [{
    name: 'school-preview-gzip',
    transform(source, id) {
      if (!id.endsWith('/src/explore/main.js')) return;
      // The server may already decode .gz responses marked Content-Encoding: gzip.
      const original = 'b=>gunzipSync(new Uint8Array(b)).buffer';
      if (!source.includes(original)) this.error('Update the school collision response adapter.');
      return source.replace(original, `buffer=>{
        const bytes=new Uint8Array(buffer);
        return bytes[0]===0x1f&&bytes[1]===0x8b ? gunzipSync(bytes).buffer : buffer;
      }`);
    },
  }],
}));
