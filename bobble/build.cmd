@echo off
cd /d "%~dp0"
npx --yes esbuild@0.25 src/main.js --bundle --minify --format=iife --alias:three=../shared/vendor/three.module.js --outfile=bobble.bundle.js
