package app.formstead.mobile;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;

public class MainActivity extends BridgeActivity {
    @Override
    protected void load() {
        super.load();
        if (bridge.getServerUrl() != null) return;

        String backend = bridge.getHost();
        bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
            private boolean isBackendApi(Uri uri) {
                String path = uri.getEncodedPath();
                return "https".equals(uri.getScheme()) && backend.equals(uri.getHost())
                    && (uri.getPort() == -1 || uri.getPort() == 443)
                    && path != null && path.startsWith("/api/");
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (!isBackendApi(request.getUrl())) return super.shouldInterceptRequest(view, request);
                // Keep remote documents out of the native bridge. API fetches and model files use HTTPS.
                boolean document = request.isForMainFrame() || request.getRequestHeaders().entrySet().stream().anyMatch(header ->
                    "Upgrade-Insecure-Requests".equalsIgnoreCase(header.getKey()) ||
                    ("Sec-Fetch-Dest".equalsIgnoreCase(header.getKey()) &&
                        ("iframe".equalsIgnoreCase(header.getValue()) || "frame".equalsIgnoreCase(header.getValue())))
                );
                if (document) {
                    return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame() && isBackendApi(request.getUrl())) {
                    openInBrowser(request.getUrl());
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, request);
            }
        });
        bridge.getWebView().setDownloadListener((url, userAgent, disposition, type, size) -> {
            Uri uri = Uri.parse(url);
            if ("https".equals(uri.getScheme())) openInBrowser(uri);
        });
    }

    private void openInBrowser(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            // Local exports can still use the Android share sheet.
        }
    }
}
