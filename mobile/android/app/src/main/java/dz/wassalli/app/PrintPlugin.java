package dz.wassalli.app;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Impression du ticket de commande : window.print() n'existe pas dans une WebView Android. */
@CapacitorPlugin(name = "WassalliPrint")
public class PrintPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (manager == null) {
                call.reject("Impression indisponible sur cet appareil");
                return;
            }
            manager.print(
                "Wassalli",
                getBridge().getWebView().createPrintDocumentAdapter("Wassalli"),
                new PrintAttributes.Builder().build()
            );
            call.resolve();
        });
    }
}
