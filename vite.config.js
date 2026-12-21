import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

// 原始碼在 app/，打包到 dist/（GitHub Actions 會把 dist 部署到 GitHub Pages）
export default defineConfig({
  root:'app',
  base:'./',
  build:{outDir:'../dist',emptyOutDir:true,target:'es2020',cssTarget:['safari17.5','chrome123','firefox120'],chunkSizeWarningLimit:2000},
  plugins:[VitePWA({
    registerType:'prompt',
    injectRegister:false,
    manifest:false,
    workbox:{
      globPatterns:['**/*.{js,css,html,png,webmanifest}'],
      maximumFileSizeToCacheInBytes:6*1024*1024,
      cleanupOutdatedCaches:true
    }
  })]
});
