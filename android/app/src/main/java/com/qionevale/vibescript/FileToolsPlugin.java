package com.qionevale.vibescript;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;

/**
 * 文件和素材工具：
 *  - pickFolder   选一个文件夹（SAF，拿持久权限）
 *  - listFiles    列出文件夹里的文件
 *  - renameFiles  批量改名（DocumentsContract.renameDocument）
 *  - saveText     导出文本到用户选的位置
 */
@CapacitorPlugin(name = "FileTools")
public class FileToolsPlugin extends Plugin {

    private String pendingText = null;

    /* ---------- 选文件夹 ---------- */
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, i, "folderPicked");
    }

    @ActivityCallback
    private void folderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("cancel");
            return;
        }
        Uri uri = result.getData().getData();
        if (uri == null) { call.reject("cancel"); return; }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri,
                    Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (Exception ignored) { }

        String treeId = "";
        try { treeId = DocumentsContract.getTreeDocumentId(uri); } catch (Exception ignored) { }
        String name = "文件夹";
        int p = treeId.lastIndexOf(':');
        if (p >= 0 && p < treeId.length() - 1) name = treeId.substring(p + 1);
        else if (p < 0 && !treeId.isEmpty()) name = treeId;

        JSObject ret = new JSObject();
        ret.put("uri", uri.toString());
        ret.put("name", name);
        call.resolve(ret);
    }

    /* ---------- 列文件 ---------- */
    @PluginMethod
    public void listFiles(PluginCall call) {
        String uriStr = call.getString("uri");
        if (uriStr == null) { call.reject("缺少 uri"); return; }
        JSArray arr = new JSArray();
        ContentResolver cr = getContext().getContentResolver();
        try {
            Uri tree = Uri.parse(uriStr);
            String treeId = DocumentsContract.getTreeDocumentId(tree);
            Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, treeId);
            String[] cols = {
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                    DocumentsContract.Document.COLUMN_MIME_TYPE,
                    DocumentsContract.Document.COLUMN_SIZE
            };
            Cursor c = cr.query(children, cols, null, null, null);
            if (c != null) {
                while (c.moveToNext()) {
                    String docId = c.getString(0);
                    String name = c.getString(1);
                    String mime = c.getString(2);
                    boolean isDir = DocumentsContract.Document.MIME_TYPE_DIR.equals(mime);
                    long size = c.isNull(3) ? 0 : c.getLong(3);
                    JSObject o = new JSObject();
                    o.put("docId", docId);
                    o.put("name", name);
                    o.put("mime", mime == null ? "" : mime);
                    o.put("size", size);
                    o.put("isDir", isDir);
                    arr.put(o);
                }
                c.close();
            }
            JSObject ret = new JSObject();
            ret.put("files", arr);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("读不到这个文件夹：" + e.getMessage());
        }
    }

    /* ---------- 批量改名 ---------- */
    @PluginMethod
    public void renameFiles(PluginCall call) {
        String uriStr = call.getString("uri");
        JSArray items = call.getArray("items");
        if (uriStr == null || items == null) { call.reject("参数不全"); return; }
        Uri tree = Uri.parse(uriStr);
        ContentResolver cr = getContext().getContentResolver();
        JSArray results = new JSArray();
        int okCount = 0;
        for (int i = 0; i < items.length(); i++) {
            JSONObject raw = items.optJSONObject(i);
            if (raw == null) continue;
            JSObject item;
            try { item = new JSObject(raw.toString()); } catch (Exception e) { continue; }
            String docId = item.getString("docId");
            String newName = item.getString("newName");
            JSObject r = new JSObject();
            r.put("docId", docId);
            r.put("newName", newName);
            r.put("oldName", "");
            if (docId == null || newName == null || newName.trim().isEmpty()) {
                r.put("ok", false);
                r.put("error", "名字空了");
                results.put(r);
                continue;
            }
            try {
                Uri docUri = DocumentsContract.buildDocumentUriUsingTree(tree, docId);
                Uri renamed = DocumentsContract.renameDocument(cr, docUri, newName);
                if (renamed == null) {
                    r.put("ok", false);
                    r.put("error", "系统不允许改名（可能是同名或该目录只读）");
                } else {
                    r.put("ok", true);
                    okCount++;
                }
            } catch (Exception e) {
                r.put("ok", false);
                r.put("error", String.valueOf(e.getMessage()));
            }
            results.put(r);
        }
        JSObject ret = new JSObject();
        ret.put("results", results);
        ret.put("okCount", okCount);
        call.resolve(ret);
    }

    /* ---------- 保存文本 ---------- */
    @PluginMethod
    public void saveText(PluginCall call) {
        String filename = call.getString("filename", "脚本.txt");
        String mime = call.getString("mime", "text/plain");
        pendingText = call.getString("text", "");
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(mime);
        i.putExtra(Intent.EXTRA_TITLE, filename);
        startActivityForResult(call, i, "fileCreated");
    }

    @ActivityCallback
    private void fileCreated(PluginCall call, ActivityResult result) {
        String text = pendingText;
        pendingText = null;
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.reject("cancel");
            return;
        }
        Uri uri = result.getData().getData();
        if (uri == null) { call.reject("cancel"); return; }
        try {
            OutputStream os = getContext().getContentResolver().openOutputStream(uri, "wt");
            if (os == null) throw new Exception("open failed");
            os.write((text == null ? "" : text).getBytes(StandardCharsets.UTF_8));
            os.flush();
            os.close();
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("写不进去：" + e.getMessage());
        }
    }
}
