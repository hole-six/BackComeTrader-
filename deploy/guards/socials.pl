s#https?://(?:www\.)?facebook\.com/(?:backcom\.?io|share/1Bhr6mVALj)/?(?=["'\s<])#https://www.facebook.com/backcomtrader.vn#g;
s#https?://(?:www\.)?(?:x|twitter)\.com/backcom_?io/?(?=["'\s<])#https://x.com/backcomtradervn#g;
s#https?://(?:www\.)?tiktok\.com/@backcom(?:\.io|io|vn)/?(?=["'\s<])#https://www.tiktok.com/\@backcomtrader.vn#g;
s#https?://(?:www\.)?youtube\.com/@backcom(?:io|global|vn|vietnam)/?(?=["'\s<])#https://www.youtube.com/\@backcomtradervn#g;
s#(<span class="sr-only">Website:</span>)backcom\.io(</span>)#${1}backcomtrader.vn${2}#g;
s#href="https://backcom\.io/(vi|en)?"(\s+class="bc-ft-info"|[^>]*class="bc-ft-info)#href="https://backcomtrader.vn/$1"$2#g;
s#https?://(?:www\.)?tiktok\.com/\@backcom(?:\.io|io|vn)/?(?=["'\s<])#https://www.tiktok.com/\@backcomtrader.vn#g;
s#https?://(?:www\.)?youtube\.com/\@backcom(?:io|global|vn|vietnam)/?(?=["'\s<])#https://www.youtube.com/\@backcomtradervn#g;
