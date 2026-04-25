const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MODULE_FILE = `package com.wlissesdevjr.gestorobras

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import java.io.File

class MultipleImageShareModule(
  private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {
  private var pendingPromise: Promise? = null

  private val activityEventListener: ActivityEventListener =
    object : BaseActivityEventListener() {
      override fun onActivityResult(
        activity: Activity,
        requestCode: Int,
        resultCode: Int,
        data: Intent?
      ) {
        if (requestCode == REQUEST_CODE) {
          pendingPromise?.resolve(null)
          pendingPromise = null
        }
      }
    }

  init {
    reactContext.addActivityEventListener(activityEventListener)
  }

  override fun getName(): String = "MultipleImageShare"

  @ReactMethod
  fun shareImages(uris: ReadableArray, promise: Promise) {
    if (pendingPromise != null) {
      promise.reject("E_SHARE_IN_PROGRESS", "A share action is already in progress.")
      return
    }

    if (uris.size() == 0) {
      promise.reject("E_NO_IMAGES", "No images were provided for sharing.")
      return
    }

    try {
      val imageUris = ArrayList<Uri>()
      for (index in 0 until uris.size()) {
        val uriString = uris.getString(index)
        if (uriString != null) {
          imageUris.add(toShareableUri(uriString))
        }
      }

      if (imageUris.isEmpty()) {
        promise.reject("E_NO_IMAGES", "No valid image URIs were provided for sharing.")
        return
      }

      val shareIntent = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
        type = "image/*"
        putParcelableArrayListExtra(Intent.EXTRA_STREAM, imageUris)
        clipData = ClipData.newUri(reactContext.contentResolver, "Fotos", imageUris.first()).apply {
          imageUris.drop(1).forEach { uri ->
            addItem(ClipData.Item(uri))
          }
        }
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }

      val chooser = Intent.createChooser(shareIntent, "Partilhar fotos")
      grantReadPermissions(shareIntent, imageUris)

      val activity = reactContext.currentActivity
      pendingPromise = promise
      if (activity != null) {
        activity.startActivityForResult(chooser, REQUEST_CODE)
      } else {
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        reactContext.startActivity(chooser)
        pendingPromise?.resolve(null)
        pendingPromise = null
      }
    } catch (error: Exception) {
      pendingPromise = null
      promise.reject("E_SHARE_FAILED", "Could not share images.", error)
    }
  }

  private fun toShareableUri(uriString: String): Uri {
    val uri = Uri.parse(uriString)
    if (uri.scheme == "content") return uri

    val filePath = uri.path ?: uriString.removePrefix("file://")
    val file = File(filePath)
    return FileProvider.getUriForFile(
      reactContext,
      "\${reactContext.packageName}.SharingFileProvider",
      file
    )
  }

  private fun grantReadPermissions(intent: Intent, imageUris: ArrayList<Uri>) {
    val packageManager = reactContext.packageManager
    val resolvedActivities = packageManager.queryIntentActivities(intent, 0)
    resolvedActivities.forEach { resolveInfo ->
      imageUris.forEach { uri ->
        reactContext.grantUriPermission(
          resolveInfo.activityInfo.packageName,
          uri,
          Intent.FLAG_GRANT_READ_URI_PERMISSION
        )
      }
    }
  }

  companion object {
    private const val REQUEST_CODE = 7314
  }
}
`;

const PACKAGE_FILE = `package com.wlissesdevjr.gestorobras

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class MultipleImageSharePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(MultipleImageShareModule(reactContext))

  override fun createViewManagers(
    reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
`;

const withMultipleImageShare = (config) =>
  withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const packageDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/src/main/java/com/wlissesdevjr/gestorobras'
      );
      fs.mkdirSync(packageDir, { recursive: true });
      fs.writeFileSync(path.join(packageDir, 'MultipleImageShareModule.kt'), MODULE_FILE);
      fs.writeFileSync(path.join(packageDir, 'MultipleImageSharePackage.kt'), PACKAGE_FILE);

      const mainApplicationPath = path.join(packageDir, 'MainApplication.kt');
      const mainApplication = fs.readFileSync(mainApplicationPath, 'utf8');
      if (!mainApplication.includes('MultipleImageSharePackage()')) {
        fs.writeFileSync(
          mainApplicationPath,
          mainApplication.replace(
            '// add(MyReactNativePackage())',
            '// add(MyReactNativePackage())\n              add(MultipleImageSharePackage())'
          )
        );
      }

      return modConfig;
    },
  ]);

module.exports = withMultipleImageShare;
