import {platform,release,arch} from 'node:os';
export function environment() {
 return {platform:platform(),release:release(),arch:arch(),node:process.version};
}
