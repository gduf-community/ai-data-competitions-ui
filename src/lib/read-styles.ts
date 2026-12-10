/**
 * Self-contained styles for the public read-only fallback. Kept as a string so
 * both the /read layout and the status route handlers can emit them inline,
 * without depending on the Tailwind bundle.
 */
export const READ_STYLES = `
.read-root{box-sizing:border-box;min-height:100vh;margin:0;background:#ffffff;color:#111827;font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif;font-size:16px;line-height:1.7;}
.read-root *,.read-root *::before,.read-root *::after{box-sizing:border-box;}
.read-header{max-width:52rem;margin:0 auto;padding:1.25rem 1rem;border-bottom:1px solid #e5e7eb;}
.read-brand{font-size:1.05rem;font-weight:600;}
.read-brand a{color:#111827;}
.read-nav{margin-top:.5rem;font-size:.9rem;}
.read-nav a{margin-right:1rem;}
.read-main{max-width:52rem;margin:0 auto;padding:1.5rem 1rem 3rem;}
.read-footer{max-width:52rem;margin:0 auto;padding:1.5rem 1rem calc(2rem + env(safe-area-inset-bottom));border-top:1px solid #e5e7eb;color:#4b5563;font-size:.875rem;}
.read-footer a{margin-right:1rem;}
.read-root a{color:#0b57d0;}
.read-root a:hover{color:#073b91;}
.read-root h1,.read-root h2,.read-root h3{line-height:1.35;word-wrap:break-word;overflow-wrap:anywhere;}
.read-root h1{font-size:1.75rem;margin:0 0 1rem;}
.read-root h2{font-size:1.25rem;margin:2rem 0 .75rem;}
.read-root h3{font-size:1.05rem;margin:1rem 0 .25rem;}
.read-root p{margin:.5rem 0;word-wrap:break-word;overflow-wrap:anywhere;}
.read-root ul,.read-root ol{padding-left:1.4rem;}
.read-root li{margin:.35rem 0;word-wrap:break-word;overflow-wrap:anywhere;}
.read-kicker{margin:0 0 .5rem;color:#4b5563;font-size:.9rem;}
.read-summary{font-size:1.05rem;}
.read-meta{list-style:none;padding:0;margin:1rem 0;border-top:1px solid #e5e7eb;border-bottom:1px solid #e5e7eb;}
.read-meta li{padding:.4rem 0;margin:0;border-bottom:1px solid #f3f4f6;}
.read-meta li:last-child{border-bottom:0;}
.read-section{margin-top:1.5rem;}
.read-rich{word-wrap:break-word;overflow-wrap:anywhere;overflow-x:auto;}
.read-rich img{max-width:100%;height:auto;}
.read-rich table{width:100%;border-collapse:collapse;margin:.75rem 0;white-space:nowrap;}
.read-rich caption{text-align:left;color:#4b5563;padding:.25rem 0;}
.read-rich th,.read-rich td{border:1px solid #e5e7eb;padding:.35rem .5rem;text-align:left;vertical-align:top;}
.read-rich pre{white-space:pre-wrap;word-wrap:break-word;background:#f3f4f6;padding:.75rem;border-radius:6px;overflow-x:auto;}
.read-rich code{white-space:pre-wrap;word-wrap:break-word;}
.read-rich blockquote{margin:.75rem 0;padding-left:.75rem;border-left:3px solid #d1d5db;color:#4b5563;}
.read-timeline li strong{display:block;color:#374151;}
.read-empty{color:#4b5563;}
.read-muted{color:#4b5563;font-size:.9rem;}
.read-trace{color:#4b5563;font-size:.875rem;word-break:break-all;}
.read-copy{margin-top:.75rem;color:#4b5563;font-size:.875rem;}
.read-copy-status{margin-left:.5rem;}
.read-url{display:block;margin-top:.4rem;padding:.25rem .4rem;background:#f3f4f6;border-radius:4px;font-size:.8rem;word-break:break-all;white-space:normal;}
.read-root a:focus-visible,.read-root button:focus-visible,.read-root [tabindex]:focus-visible{outline:3px solid #b45309;outline-offset:2px;}
.read-actions{margin-top:2rem;padding-top:1rem;border-top:1px solid #e5e7eb;}
.read-actions a,.read-actions .read-button{display:inline-block;margin:0 1rem .5rem 0;}
.read-button{font:inherit;color:#0b57d0;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline;}
.read-list{list-style:none;padding:0;margin:0;}
.read-card{border:1px solid #e5e7eb;border-radius:8px;padding:1rem;margin:0 0 1rem;}
.read-card h2{margin:.25rem 0 .5rem;font-size:1.2rem;}
.read-card p{margin:.35rem 0;}
.read-pager{margin:1.5rem 0;}
.read-pager a,.read-pager span{margin-right:1rem;}
.read-notice{border:1px solid #f59e0b;background:#fffbeb;border-radius:8px;padding:1rem;}
@media (max-width:480px){
  .read-header,.read-main,.read-footer{padding-left:.75rem;padding-right:.75rem;}
  .read-root h1{font-size:1.5rem;}
}
`;
