"use client";
import { useState } from "react";
import {
  Archive,
  FolderOpen,
  FilePlus2,
  RotateCcw,
  Trash2,
  DraftingCompass,
} from "lucide-react";
import { setDxfArchived } from "@/server/actions/studio";
import type { Design } from "@/lib/studio/model";
import type { StudioProps } from "./studio";
import { DesignLibrary } from "./library";
import { Importer } from "./importer";
import "./studio.css";

type FileRow = Pick<Design, "id" | "code" | "name" | "version">;
export function libraryUrl(
  locale: string,
  customer?: string,
  library = "open",
) {
  const params = new URLSearchParams({ library });
  if (customer) params.set("customer", customer);
  return "/" + locale + "/calculator?" + params;
}

export function StudioHome({
  locale,
  manage,
  customer,
}: {
  locale: string;
  manage: boolean;
  customer?: string;
}) {
  const ka = locale === "ka";
  return (
    <div className="ds">
      <header className="ds-head">
        <h1>Design Studio</h1>
      </header>
      <section className="ds-panel ds-start">
        <DraftingCompass size={44} strokeWidth={1.3} />
        <h2>{ka ? "აირჩიე ნახაზი" : "Choose a drawing"}</h2>
        <p>
          {ka
            ? "გახსენი შენახული დიზაინი ან მონახაზი ბიბლიოთეკიდან."
            : "Open a saved design or draft from the library."}
        </p>
        <div className="ds-tools">
          <a className="ds-link ds-primary" href={libraryUrl(locale, customer)}>
            <FolderOpen size={17} />
            {ka ? "ნახაზების ბიბლიოთეკა" : "Design library"}
          </a>
          {manage && (
            <a
              className="ds-link"
              href={libraryUrl(locale, customer, "import")}
            >
              <FilePlus2 size={17} />
              {ka ? "ახალი ორნამენტი" : "New design"} · DXF
            </a>
          )}
        </div>
      </section>
    </div>
  );
}

function ConfirmArchive({
  file,
  archive,
  ka,
  cancel,
  done,
}: {
  file: FileRow;
  archive: boolean;
  ka: boolean;
  cancel: () => void;
  done: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState(false);
  const label = archive
    ? ka
      ? "არქივში გადატანა"
      : "Move to archive"
    : ka
      ? "აღდგენა"
      : "Restore";
  return (
    <div
      className="ds-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <section className="ds-panel ds-confirm">
        <h2>{label}</h2>
        <b>
          {file.code} · {file.name}
        </b>
        <p>
          {archive
            ? ka
              ? "ნახაზი გაქრება აქტიური სიიდან. ძველი შეკვეთების ისტორია დარჩება. დაკავშირებული მონახაზებისა და შეთავაზებების რედაქტირებისთვის ჯერ აღადგინე ნახაზი."
              : "This removes the drawing from the active library. Order history is kept. Restore it to edit linked drafts and quotes."
            : ka
              ? "ნახაზი ისევ გამოჩნდება ბიბლიოთეკაში."
              : "The drawing will return to the active library."}
        </p>
        {error && (
          <p role="alert">
            {ka
              ? "ცვლილება ვერ მოხერხდა. განაახლე გვერდი."
              : "Could not update the library. Refresh the page."}
          </p>
        )}
        <div className="ds-tools">
          <button disabled={busy} onClick={cancel}>
            {ka ? "გაუქმება" : "Cancel"}
          </button>
          <button
            disabled={busy}
            className="ds-main"
            onClick={async () => {
              setBusy(true);
              try {
                await setDxfArchived({
                  id: file.id,
                  version: file.version,
                  archive,
                  confirmed: true,
                });
                done();
              } catch {
                fail(true);
                setBusy(false);
              }
            }}
          >
            {archive ? <Trash2 size={15} /> : <RotateCcw size={15} />}
            {label}
          </button>
        </div>
      </section>
    </div>
  );
}

export function DxfArchive({
  locale,
  files,
  customer,
}: {
  locale: string;
  files: FileRow[];
  customer?: string;
}) {
  const ka = locale === "ka";
  const [file, setFile] = useState<FileRow>();
  const href = libraryUrl(locale, customer);
  return (
    <div className="ds">
      <header className="ds-head">
        <h1>{ka ? "ნახაზების არქივი" : "Design archive"}</h1>
        <a className="ds-link" href={href}>
          <FolderOpen size={16} />
          {ka ? "ნახაზების ბიბლიოთეკა" : "Design library"}
        </a>
      </header>
      <section className="ds-panel">
        {!files.length && (ka ? "არქივი ცარიელია" : "The archive is empty")}
        {files.map((d) => (
          <div className="ds-row" key={d.id}>
            <span>
              {d.code} · {d.name}
            </span>
            <button onClick={() => setFile(d)}>
              <RotateCcw size={15} />
              {ka ? "აღდგენა" : "Restore"}
            </button>
          </div>
        ))}
      </section>
      {file && (
        <ConfirmArchive
          file={file}
          archive={false}
          ka={ka}
          cancel={() => setFile(undefined)}
          done={() => window.location.assign(href)}
        />
      )}
    </div>
  );
}

export function StudioPicker({
  props,
  open,
}: {
  props: StudioProps;
  open: (d: Design, boardId?: string, template?: string) => void;
}) {
  const { locale, designs, initialCustomer, manage, saved, variants } = props;
  const ka = locale === "ka";
  const [upload, setUpload] = useState(!!props.importOnOpen && manage);
  const [file, setFile] = useState<FileRow>();
  const href = libraryUrl(locale, initialCustomer);
  return (
    <div className="ds ds-picker">
      <header className="ds-head">
        <div>
          <small>DESIGN STUDIO</small>
          <h1>{ka ? "ნახაზების ბიბლიოთეკა" : "Design library"}</h1>
        </div>
        {manage && (
          <div className="ds-tools">
            <a
              className="ds-link"
              href={libraryUrl(locale, initialCustomer, "archive")}
            >
              <Archive size={16} />
              {ka ? "არქივი" : "Archive"}
            </a>
            <button className="ds-main" onClick={() => setUpload(true)}>
              <FilePlus2 size={16} />
              {ka ? "ახალი ორნამენტი" : "New design"} · DXF
            </button>
          </div>
        )}
      </header>
      <DesignLibrary
        designs={designs}
        ka={ka}
        active=""
        catalog={props.catalog}
        choose={(d) => open(d)}
        archive={manage ? setFile : undefined}
      >
        {!!designs.length && !!saved.length && (
          <label>
            {ka ? "ჩემი პირადი მონახაზები" : "My private drafts"}
            <select value="" onChange={(e) => open(designs[0], e.target.value)}>
              <option value="">—</option>
              {saved.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {!!variants.length && (
          <label>
            {ka ? "საერთო შაბლონები" : "Shared templates"}
            <select
              value=""
              onChange={(e) => open(designs[0], undefined, e.target.value)}
            >
              <option value="">—</option>
              {variants.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </DesignLibrary>
      {upload && (
        <Importer
          catalog={props.catalog}
          ka={ka}
          close={() => setUpload(false)}
          created={(d) => open(d)}
        />
      )}
      {file && (
        <ConfirmArchive
          file={file}
          archive
          ka={ka}
          cancel={() => setFile(undefined)}
          done={() => window.location.assign(href)}
        />
      )}
    </div>
  );
}
