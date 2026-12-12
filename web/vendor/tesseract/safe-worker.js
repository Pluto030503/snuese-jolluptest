// Project lifecycle wrapper: bound even failed/incomplete OCR worker initialization.
setTimeout(()=>self.close(),155000);
importScripts('./worker.min.js');
