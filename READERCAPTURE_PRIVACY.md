# ReaderCapture — Privacy Policy

Updated 21 December 2026 for ReaderCapture 1.0.0 for Google Chrome. The capture and storage practices below also cover version 0.4.1. PDF source inspection, text extraction, OCR, document search and PDF editing apply to version 1.0.0.

## Purpose

ReaderCapture helps you save, organize and export documents you can access in a browser tab or open from your device. Use it only for material you are authorized to save.

## What ReaderCapture processes

- **Active tab.** When you connect a tab, ReaderCapture uses its tab and window identifiers, URL and title. Depending on the tool you choose, it reads the page layout, scrolling position, document links, visible text, text layers, images, graphics and page boundaries. The capture tool takes screenshots that can include personal or confidential information visible on screen. Preloading scrolls the viewer and may cause the website to load more pages.
- **PDF discovery.** When you request document analysis or saving with Chrome DevTools open on the document tab, ReaderCapture can inspect that tab’s network log. The log may include sensitive URLs, headers and request details. The extension checks network entries for PDF candidates, reads candidate response bodies including binary responses, and can assemble matching parts of a PDF already received by Chrome. It processes this information locally. It does not send the network log to the developer or replay logged requests to reconstruct a response.
- **Local files and text.** ReaderCapture processes PDFs, images and collection backups you choose to import. It uses document content for the requested preview, editing, text recognition, assembly and export. OCR uses language models bundled with the extension. It runs on your device.
- **Exports.** Documents, text, images and backups are saved at your request. Files may contain sensitive text, metadata or images. Cropping a PDF may leave underlying content intact. Review files before sharing them.

## Network activity and sharing

ReaderCapture does not upload your screenshots, local files, extracted text, OCR results or network logs to the developer or to a cloud processing service. It does not sell personal data, use advertising or analytics trackers, or require a ReaderCapture account.

- Opening or saving a linked document may request that file from its source server. The site receives the usual browser request, which may include cookies for that site. This is separate from checking responses already available in DevTools.
- The optional search field may be filled from the document title, heading or identifier. If you click a search button, the field contents are sent in a new tab to the selected provider, Google Scholar, OpenAlex or Google Search. Review the field before searching. You can use the other tools without running a search.
- Websites, search services and Chrome handle requests and browser data under their own privacy policies.

## Storage, retention and control

ReaderCapture stores page collections, source information associated with captures, scan records and image tiles in local IndexedDB databases. Preferences, interface and OCR languages, and the last scan reference use local browser storage. The connected tab reference uses Chrome session storage. Temporary document transfers between extension views use local IndexedDB. They are removed on retrieval, and transfers more than an hour old are eligible for cleanup during subsequent transfers.

Network candidates are held in memory during inspection and cleared on a new scan, navigation or when the DevTools context closes. Chrome manages its own network log separately.

You can delete captured pages or start a new collection. Some scan data and settings can remain until you remove the extension. Export files you want to keep before uninstalling. Uninstalling removes the extension’s own local storage. Downloaded files remain in the location you chose until you delete them. Local extension storage is not an encrypted vault. Avoid saving sensitive material on shared or untrusted devices.

## Chrome permissions

- `activeTab` provides temporary access to the tab you select.
- `scripting` runs packaged scripts in that tab to locate document sources, read accessible page content, measure layout and coordinate scrolling, printing and capture.
- `sidePanel` displays the controls beside the document.
- `storage` stores preferences and tab references locally or for the browser session.
- `downloads` saves the PDF, HTML, image, archive and backup files you request.
- `unlimitedStorage` accommodates large collections, scan tiles and local document transfers.

## Limited Use

ReaderCapture's use of information received from Google APIs adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact and updates

For privacy-related questions, contact the developer through the [Various Tools repository](https://github.com/ThanosZr/various-tools/issues). Do not include private documents or sensitive personal information in public issues. This policy will be updated if the extension's data handling changes.
