'use client';

// A Settings delete button with a confirm dialog (prototype confirmDialog with danger: true).
// The action is a server action that acts only on the logged-in account.

import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { Icon } from '@/components/ui/Icon';

function ConfirmButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="button button-danger" type="submit" disabled={pending}>{pending ? 'Deleting…' : label}</button>;
}

export function DangerButton({ label, title, text, action, danger = false, disabled = false }: {
  label: string; title: string; text: string; action: () => Promise<void>; danger?: boolean; disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className={`button ${danger ? 'button-danger' : 'button-secondary'}`} type="button" disabled={disabled} onClick={() => dialog.current?.showModal()}>
        {!danger && <Icon name="i-trash" />}{label}
      </button>
      <dialog ref={dialog} className="ui-dialog">
        <h2>{title}</h2>
        <p>{text}</p>
        <form action={action} className="ui-actions">
          <button className="button button-secondary" type="button" onClick={() => dialog.current?.close()}>Cancel</button>
          <ConfirmButton label={label} />
        </form>
      </dialog>
    </>
  );
}
