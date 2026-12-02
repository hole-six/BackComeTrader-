# Rewrite links to the old app (app.backcom.io) to our own /app. Usage: APPBASE=/vi/app perl -0777 -i -p applinks.pl file...
BEGIN { $b = $ENV{APPBASE} || '/app'; }
s#https?://app\.backcom\.io(?:/vi)?/dashboard/([A-Za-z0-9_./-]+)#$b/$1#g;
s#https?://app\.backcom\.io(?:/vi)?/dashboard/?(?=["'\s<?\#])#$b/dashboard#g;
s#https?://app\.backcom\.io(?:/vi)?/([A-Za-z][A-Za-z0-9_./-]*)#$b/$1#g;
s#https?://app\.backcom\.io(?:/vi)?/?(?=["'\s<?\#])#$b/login#g;
