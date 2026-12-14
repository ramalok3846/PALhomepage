package kr.ramalok.palnative;

import androidx.core.content.FileProvider;

/** 앱 업데이트(받은 APK)를 설치 화면에 넘길 때 쓰는 파일 공유자. Capacitor 의 기본 FileProvider 와 겹치지 않게 따로 만들었어요. */
public class PalFileProvider extends FileProvider { }
