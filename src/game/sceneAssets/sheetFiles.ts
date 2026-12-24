// The loader's XML files are vector sheets, hundreds of frames in up to two megabytes, and it
// parses each whole file in one task. Here a sheet is only split into its frames' texts, each
// parsed when it is cut (art/svg/sheet.ts).
import { vectorSheet } from "../../art/index.ts";

/** The loader events and file fields this module uses. */
interface SheetFile {
  data: unknown;
  onProcess: () => void;
  readonly onProcessComplete: () => void;
  readonly onProcessError: () => void;
  readonly type: string;
  readonly xhrLoader: { readonly responseText: string } | null;
}

interface SheetLoader {
  off(event: string, listener: (...args: never[]) => void): unknown;
  on(event: string, listener: (...args: never[]) => void): unknown;
}

/** Caches each XML file the loader takes from now on as a VectorSheet. Returns the call that stops. */
export function splitSheetFiles(loader: SheetLoader): () => void {
  const added = (_key: string, _type: string, _loader: unknown, file: SheetFile): void => {
    if (file.type !== "xml") {
      return;
    }
    file.onProcess = () => {
      const sheet = vectorSheet(file.xhrLoader?.responseText ?? "");
      if (sheet) {
        file.data = sheet;
        file.onProcessComplete();
      } else {
        file.onProcessError();
      }
    };
  };
  loader.on("addfile", added);
  return () => {
    loader.off("addfile", added);
  };
}
