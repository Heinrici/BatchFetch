# BatchFetch for FuckingFast

Queue RAR archives from FuckingFast links in Chrome or Edge. BatchFetch downloads one file at a time into a single subfolder of your browser’s download directory. No build tools or separate app are required.

## Install

1. On GitHub, select **Code → Download ZIP**. Extract the ZIP and keep the extracted folder somewhere permanent.
2. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
3. Turn on **Developer mode** and select **Load unpacked**.
4. Choose the folder containing `manifest.json`. If you see another folder inside the extracted ZIP, open it first.
5. Open the browser’s Extensions menu and select **BatchFetch for FuckingFast**. Pin it for quick access.

## Download a batch

1. Paste links or mixed text into the box, or select one or more plain `.txt` files. Include the filename after the # when available. Example format only — `https://fuckingfast.co/example123#archive.part01.rar`.
2. Enter a single folder name. The default is `Compressed`. To use another drive, change your browser’s default download location first. For unattended batches, turn off the browser’s prompt to choose a save location for each file.
3. Select **Start batch**. Keep the BatchFetch tab open and your computer awake. Complete any site verification in the file tab. Ignore ad popups.
4. Check progress in the queue. A failed file does not stop the next one. After the batch ends, select **Retry unfinished** to try failed or stopped items again.

Duplicate URLs in one batch are skipped. Existing files are preserved with numbered names for new copies. **Stop** cancels the queue and may take a moment. Closing or reloading the extension page loses the queue.

## Troubleshooting

- **No links found** — include the full web address. Markdown bullets and escaped underscores are supported.
- **Timeout or no file link** — check that the page is available and verification completed. Changes to the host’s page can break link detection.
- **Skipped file** — the preliminary request must reach `dl.fuckingfast.co`, return a RAR signature and provide a usable .rar name through the link, headers or page. A signature check cannot verify the entire file or its safety.
- **Update** — replace the extension files with the latest extracted version and click **Reload** on the extensions page. Reopen BatchFetch after updating.

## Permissions and privacy

BatchFetch uses the downloads permission to start, track and cancel downloads, scripting and host access to resolve links on FuckingFast pages, and local storage to remember the folder name. Text files are parsed locally. The browser contacts the file host to resolve and download each archive. Only download files you have permission to access and trust.
