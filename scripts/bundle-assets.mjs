// Put the MediaPipe WASM runtime into dist/ and check that the hand model is
// there, so that the extension reads them from the host it is published on
// and needs no other host (school filters often block CDNs).
//
//   dist/tasks-vision-{version}/wasm/        copied from node_modules
//   dist/models/gesture_recognizer.task      kept in the repository
//
// Usage: node ./scripts/bundle-assets.mjs
import path from 'path';
import fs from 'fs-extra';
import {fileURLToPath} from 'url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(projectRoot, 'dist');

// The only model this extension uses: MediaPipe Gesture Recognizer (hand
// landmarks and hand shapes).
const MODELS = ['gesture_recognizer.task'];

const tasksVisionDir = path.join(projectRoot, 'node_modules/@mediapipe/tasks-vision');
const {version} = fs.readJsonSync(path.join(tasksVisionDir, 'package.json'));

const wasmDir = path.join(distDir, `tasks-vision-${version}`, 'wasm');
fs.emptyDirSync(wasmDir);
fs.copySync(path.join(tasksVisionDir, 'wasm'), wasmDir);
console.log(`✓ Copied: dist/tasks-vision-${version}/wasm/ (${fs.readdirSync(wasmDir).length} files)`);

for (const file of MODELS) {
    const target = path.join(distDir, 'models', file);
    if (!fs.existsSync(target)) {
        // The model is committed to the repository and is not downloaded here.
        console.error(`✗ Missing: dist/models/${file} (restore it with: git checkout -- dist/models)`);
        process.exit(1);
    }
    console.log(`- Kept: dist/models/${file} (${fs.statSync(target).size} bytes)`);
}
