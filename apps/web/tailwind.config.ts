import nebulaPreset from '@nebula/config/tailwind/preset';
import type { Config } from 'tailwindcss';

const config: Config = {
  presets: [nebulaPreset],
  content: [
    './src/**/*.{ts,tsx}',
    './node_modules/@nebula/ui/src/**/*.{ts,tsx}',
  ],
};

export default config;
