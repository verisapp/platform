'use client';

// Delete button with a confirm dialog, ported from the prototype's confirmDialog(). The delete
// itself is a server action that checks ownership (lib/server/test-actions.ts removeTest).

import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { removeTest } from '@/lib/server/test-actions';

function ConfirmButton() {
  const { pending } = useFormStatus();
  return <button className="button button-danger" type="submit" disabled={pending}>{pending ? 'Deleting…' : 'Delete test'}</button>;
}

export function DeleteTestButton({ testId, agentId, fileName, small = true }: { testId: string; agentId: string; fileName: string; small?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className={`button button-secondary${small ? ' button-small' : ''}`} type="button" onClick={() => dialog.current?.showModal()}><Icon name="i-trash" />Delete</button>
      <dialog ref={dialog} className="ui-dialog">
        <h2>Delete this test?</h2>
        <p>The report, its settings and the stored trade file ({fileName}) are deleted for good. The agent version stays.</p>
        <form action={removeTest} className="ui-actions">
          <input type="hidden" name="testId" value={testId} />
          <input type="hidden" name="agentId" value={agentId} />
          <button className="button button-secondary" type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <ConfirmButton />
        </form>
      </dialog>
    </>
  );
}
