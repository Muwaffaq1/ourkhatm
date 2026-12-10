import type { Metadata } from 'next';
import { BandArt } from '@/components/band-art';
import { BandHeader } from '@/components/ui';
import { RestoreCode, SaveCode } from './recover-screen';

export const metadata: Metadata = { title: 'Recovery code' };

export default function RecoverPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-[520px] px-5 pb-16">
      <BandHeader art={<BandArt kind="arches" />} title="Keep your circles" />
      <div className="relative -mt-14 grid gap-4">
        <SaveCode />
        <RestoreCode />
      </div>
    </main>
  );
}
