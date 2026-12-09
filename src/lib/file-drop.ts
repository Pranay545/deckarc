import { filterAudioFiles } from "./file-metadata";

interface DroppedCollection {
  files: File[];
  label: string;
}

function readFileEntry(entry: FileSystemFileEntry): Promise<File | null> {
  return new Promise((resolve) => {
    entry.file(
      (file) => resolve(file),
      () => resolve(null),
    );
  });
}

async function readDirectoryEntries(
  entry: FileSystemDirectoryEntry,
): Promise<FileSystemEntry[]> {
  const reader = entry.createReader();
  const entries: FileSystemEntry[] = [];
  let batch: FileSystemEntry[] = [];

  do {
    batch = await new Promise<FileSystemEntry[]>((resolve) => {
      reader.readEntries(
        (results) => resolve(results),
        () => resolve([]),
      );
    });
    entries.push(...batch);
  } while (batch.length > 0);

  return entries;
}

async function walkEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) {
    const file = await readFileEntry(entry as FileSystemFileEntry);
    return file ? [file] : [];
  }
  if (entry.isDirectory) {
    const children = await readDirectoryEntries(entry as FileSystemDirectoryEntry);
    const nested = await Promise.all(children.map(walkEntry));
    return nested.flat();
  }
  return [];
}

/**
 * Supports multi-file drops and folder drops. Falls back to DataTransfer.files
 * when the entries API is unavailable.
 */
export async function collectDroppedFiles(
  dataTransfer: DataTransfer,
): Promise<DroppedCollection> {
  const items = Array.from(dataTransfer.items ?? []);
  const entries = items
    .map((item) => {
      const getEntry = (
        item as DataTransferItem & {
          webkitGetAsEntry?: () => FileSystemEntry | null;
        }
      ).webkitGetAsEntry;
      return typeof getEntry === "function" ? getEntry.call(item) : null;
    })
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (entries.length === 0) {
    const files = filterAudioFiles(Array.from(dataTransfer.files ?? []));
    return {
      files,
      label: files.length > 0 ? `Dropped files (${files.length})` : "Dropped files (0)",
    };
  }

  const walked = await Promise.all(entries.map(walkEntry));
  const allFiles = filterAudioFiles(walked.flat());
  const firstDirectory = entries.find((entry) => entry.isDirectory);
  const label =
    firstDirectory && entries.length === 1
      ? `${firstDirectory.name} (${allFiles.length} files)`
      : `Dropped items (${allFiles.length} files)`;

  return { files: allFiles, label };
}

/** Derive a friendly crate label from a webkitdirectory file list. */
export function folderLabelFromFiles(files: File[]): string {
  if (files.length === 0) return "No folder selected";
  const relative = files[0]?.webkitRelativePath ?? "";
  const root = relative.split("/")[0];
  if (root) return `${root} (${files.length} files)`;
  return `Selected files (${files.length})`;
}
