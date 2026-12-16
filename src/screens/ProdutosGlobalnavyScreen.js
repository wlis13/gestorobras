import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  buildGlobalnavyAcademy,
  getGlobalnavyProducts,
} from '../data/globalnavyProducts';
import { buildEnglishCourse, ENGLISH_COURSE_META } from '../data/englishCourse';
import { playAcademySound } from '../utils/academySounds';

const ACADEMY_PROGRESS_KEY = '@gestorobras/globalnavy-academy-progress';
const ENGLISH_PROGRESS_KEY = '@gestorobras/english-course-progress';

// Cursos disponíveis na área Cursos (todas as empresas). Cada curso tem
// progresso, XP e streak próprios, separados por usuário.
const COURSES = [
  {
    id: 'epoxi',
    title: 'Curso de Revestimento Epóxi',
    shortTitle: 'Revestimento Epóxi',
    subtitle: 'Curso guiado com materiais, PDFs e fichas técnicas.',
    icon: 'layers-outline',
    coachName: 'GN Coach',
  },
  {
    id: 'ingles',
    title: ENGLISH_COURSE_META.title,
    shortTitle: 'Inglês',
    subtitle: ENGLISH_COURSE_META.subtitle,
    icon: ENGLISH_COURSE_META.icon,
    coachName: 'English Coach',
  },
];
const ACADEMY_SOUND_KEY = '@gestorobras/globalnavy-academy-sound';

// Pronúncia do Curso de Inglês: lê somente os blocos/frases em inglês,
// nunca as explicações em português. Voz en-US quando disponível, com
// en-GB como alternativa, um pouco mais lenta para facilitar o aprendizado.
let englishVoicePromise = null;

const stopEnglishSpeech = () => {
  try {
    const result = Speech.stop();
    if (result?.catch) result.catch(() => {});
  } catch {
    // Sem voz disponível: a lição continua normalmente.
  }
};

const cleanEnglishSpeechText = (value) => String(value ?? '')
  .replace(/_{2,}/g, '...')
  .replace(/\s*\/\s*/g, ', ')
  .replace(/[«»“”]/g, '')
  .replace(/\s+/g, ' ')
  .trim();

const getEnglishVoice = () => {
  if (!englishVoicePromise) {
    englishVoicePromise = Speech.getAvailableVoicesAsync()
      .then((voices) => {
        const normalized = (voices ?? []).map((voice) => ({
          ...voice,
          normalizedLanguage: String(voice?.language ?? '').replace(/_/g, '-').toLowerCase(),
        }));
        return normalized.find((voice) => voice.normalizedLanguage === 'en-us')
          ?? normalized.find((voice) => voice.normalizedLanguage.startsWith('en-us'))
          ?? normalized.find((voice) => voice.normalizedLanguage === 'en-gb')
          ?? normalized.find((voice) => voice.normalizedLanguage.startsWith('en-gb'))
          ?? normalized.find((voice) => voice.normalizedLanguage.startsWith('en'))
          ?? null;
      })
      .catch(() => null);
  }
  return englishVoicePromise;
};

const speakEnglish = async (value, allowFallback = true) => {
  const text = cleanEnglishSpeechText(value);
  if (!text) return;
  try {
    await Speech.stop().catch(() => {});
    const voice = allowFallback ? await getEnglishVoice() : null;
    Speech.speak(text, {
      language: voice?.language || (allowFallback ? 'en-US' : 'en-GB'),
      voice: voice?.identifier,
      rate: 0.9,
      pitch: 1,
      onError: () => {
        if (allowFallback) speakEnglish(text, false);
      },
    });
  } catch {
    if (allowFallback) speakEnglish(text, false);
  }
};

// Evita colocar botão de pronúncia em respostas/explicações em português.
const PORTUGUESE_TEXT_MARKERS = /\b(você|onde|qual|quais|como|estou|está|estão|quero|quer|obrigado|obrigada|prazer|trabalho|trabalhar|filhos|filho|casado|comida|preço|horário|manhã|noite|casa|perto|longe|direita|esquerda|frente|banheiro|ferramentas|começou|começa|cliente|precisa|preciso|ajuda|conta|quanto|quantas|custa|significa|horas|são|pessoas|responder|porquê|perguntar|pergunta|pedir|licença|dizer|lugar|prazo|martelo|furadeira|escada|tinta|frequência|sempre|nunca|vezes|domingo|hoje|saber|levantar|dormir|acordar|tenho|muito|sozinho|sou|cinco|dias|leva|incluído|novo|fica|aeroporto|táxi|virar|seguir|perdi|isso|verbo|morar|ele|ela|eles|elas|só|abre|traduz|serve|para|gramaticalmente|errado|soa|ordem|educado|gostaria|pagar|sentar|gostou|açúcar|cheio|cobra|material incluído|orçamento|mão|obra|se|de|da|dos|das|em|com|sem|por|ao|à|às|é|não|um|uma|meu|minha|meus|minhas|seu|sua|seus|suas)\b/i;

const isLikelyEnglishText = (value) => {
  const text = cleanEnglishSpeechText(value);
  if (!/[A-Za-z]/.test(text)) return false;
  // Nomes próprios dentro de frases em inglês não são texto em português.
  const withoutProperNames = text.replace(/\bSão (Paulo|Tomé)(?![A-Za-zÀ-ÿ])/gi, '');
  if (/[áàâãéêíóôõúç]/i.test(withoutProperNames)) return false;
  return !PORTUGUESE_TEXT_MARKERS.test(withoutProperNames);
};

const extractQuotedEnglish = (prompt) => {
  const quoted = [...String(prompt ?? '').matchAll(/“([^”]+)”/g)]
    .map((match) => cleanEnglishSpeechText(match[1]))
    .filter(isLikelyEnglishText);
  return quoted.join('. ');
};

// Estilos da tela (Cursos) gerados a partir da paleta da empresa.
function useStyles() {
  const { colors, paletteId } = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => createStyles(colors), [paletteId]);
}

const getTodayKey = () => new Date().toISOString().slice(0, 10);

const getYesterdayKey = () => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date.toISOString().slice(0, 10);
};

const createInitialAcademyProgress = () => ({
  completedLessons: [],
  xp: 0,
  streak: 0,
  lastStudyDate: null,
  currentLessonId: null,
  lastActivityAt: null,
  lessonDrafts: {},
});

const normalizeAcademyProgressState = (value) => ({
  ...createInitialAcademyProgress(),
  ...(value ?? {}),
  completedLessons: Array.isArray(value?.completedLessons) ? value.completedLessons : [],
  lessonDrafts: value?.lessonDrafts && typeof value.lessonDrafts === 'object' ? value.lessonDrafts : {},
});

const clampStepIndex = (value, stepsLength) => {
  const numeric = Number.isFinite(value) ? value : 0;
  return Math.max(0, Math.min(numeric, Math.max(stepsLength, 0)));
};

export default function ProdutosGlobalnavyScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  // Cor de cada lição vem da paleta escolhida (alterna primary/secondary),
  // em vez das cores fixas dos dados do curso.
  const lessonColorFor = (lesson) => {
    const key = String(lesson?.id ?? lesson?.title ?? '');
    let hash = 0;
    for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
    return hash % 2 === 0 ? colors.primary : colors.secondary;
  };
  const { user } = useAuth();
  const [selectedCourseId, setSelectedCourseId] = useState('epoxi');
  const [progressByCourse, setProgressByCourse] = useState({
    epoxi: createInitialAcademyProgress(),
    ingles: createInitialAcademyProgress(),
  });
  const academyProgress = progressByCourse[selectedCourseId] ?? createInitialAcademyProgress();
  const selectedCourse = COURSES.find((course) => course.id === selectedCourseId) ?? COURSES[0];
  const [selectedLesson, setSelectedLesson] = useState(null);
  const [activeStep, setActiveStep] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState(null);
  const [answerState, setAnswerState] = useState(null);
  const [lessonScore, setLessonScore] = useState(0);
  const [academySoundEnabled, setAcademySoundEnabled] = useState(true);

  const products = useMemo(() => getGlobalnavyProducts(), []);
  const epoxyLessons = useMemo(
    () => buildGlobalnavyAcademy(products).map((lesson) => ({ ...lesson, courseId: 'epoxi' })),
    [products]
  );
  const englishLessons = useMemo(
    () => buildEnglishCourse().map((lesson) => ({ ...lesson, courseId: 'ingles' })),
    []
  );
  const lessonsByCourse = useMemo(
    () => ({ epoxi: epoxyLessons, ingles: englishLessons }),
    [epoxyLessons, englishLessons]
  );
  const academyLessons = lessonsByCourse[selectedCourseId] ?? epoxyLessons;
  const progressStorageKeys = useMemo(() => ({
    epoxi: `${ACADEMY_PROGRESS_KEY}:${user?.id ?? 'anonymous'}`,
    ingles: `${ENGLISH_PROGRESS_KEY}:${user?.id ?? 'anonymous'}`,
  }), [user?.id]);
  const coachScale = useRef(new Animated.Value(1)).current;
  const feedbackScale = useRef(new Animated.Value(0)).current;
  const completionScale = useRef(new Animated.Value(0)).current;

  // A pronúncia nunca continua tocando ao trocar de curso/tela/passo
  // nem depois que a tela de Cursos sai de cena.
  useEffect(() => {
    stopEnglishSpeech();
  }, [selectedCourseId, activeStep]);

  useEffect(() => () => {
    stopEnglishSpeech();
  }, []);

  const closeLesson = () => {
    stopEnglishSpeech();
    setSelectedLesson(null);
  };

  const renderPronunciationButton = (text, { trusted = false, onDark = false } = {}) => {
    const speechText = cleanEnglishSpeechText(text);
    if (!speechText || (!trusted && !isLikelyEnglishText(speechText))) return null;
    return (
      <TouchableOpacity
        style={[
          styles.pronunciationButton,
          onDark && styles.pronunciationButtonOnDark,
        ]}
        activeOpacity={0.82}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        accessibilityRole="button"
        accessibilityLabel={`Ouvir pronúncia em inglês: ${speechText}`}
        onPress={() => speakEnglish(speechText)}
      >
        <Ionicons
          name="volume-high-outline"
          size={22}
          color={onDark ? '#FFFFFF' : colors.primary}
        />
      </TouchableOpacity>
    );
  };

  useEffect(() => {
    let mounted = true;

    const loadCourseProgress = async (courseId) => {
      const stored = await AsyncStorage.getItem(progressStorageKeys[courseId]);
      // Migração do progresso antigo do curso de epóxi (chave sem usuário).
      const legacyStored = !stored && courseId === 'epoxi' && user?.id
        ? await AsyncStorage.getItem(ACADEMY_PROGRESS_KEY)
        : null;
      const progressValue = stored ?? legacyStored;
      if (!progressValue) return createInitialAcademyProgress();
      if (!stored && legacyStored && user?.id) {
        await AsyncStorage.setItem(progressStorageKeys[courseId], legacyStored);
      }
      return normalizeAcademyProgressState(JSON.parse(progressValue));
    };

    Promise.all([loadCourseProgress('epoxi'), loadCourseProgress('ingles')])
      .then(([epoxi, ingles]) => {
        if (mounted) setProgressByCourse({ epoxi, ingles });
      })
      .catch(() => {});

    AsyncStorage.getItem(ACADEMY_SOUND_KEY)
      .then((stored) => {
        if (!mounted || stored === null) return;
        setAcademySoundEnabled(stored !== 'false');
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [progressStorageKeys, user?.id]);

  const persistAcademyProgress = async (nextProgress, courseId = selectedCourseId) => {
    const normalizedProgress = normalizeAcademyProgressState(nextProgress);
    setProgressByCourse((previous) => ({ ...previous, [courseId]: normalizedProgress }));
    try {
      await AsyncStorage.setItem(progressStorageKeys[courseId], JSON.stringify(normalizedProgress));
    } catch {}
  };

  const courseCompletionFor = (courseId) => {
    const lessons = lessonsByCourse[courseId] ?? [];
    if (lessons.length === 0) return 0;
    const completed = progressByCourse[courseId]?.completedLessons?.length ?? 0;
    return Math.round((completed / lessons.length) * 100);
  };

  const persistAcademySound = async (enabled) => {
    setAcademySoundEnabled(enabled);
    try {
      await AsyncStorage.setItem(ACADEMY_SOUND_KEY, String(enabled));
    } catch {}
  };

  const academyPath = useMemo(() => {
    const completed = new Set(academyProgress.completedLessons);
    return academyLessons.map((lesson, index) => {
      const previousLesson = academyLessons[index - 1];
      const unlocked = index === 0 || completed.has(previousLesson?.id);
      return {
        ...lesson,
        completed: completed.has(lesson.id),
        inProgress: Boolean(academyProgress.lessonDrafts?.[lesson.id]) && !completed.has(lesson.id),
        unlocked,
      };
    });
  }, [academyLessons, academyProgress.completedLessons, academyProgress.lessonDrafts]);

  const academyCompletion = useMemo(() => {
    if (academyLessons.length === 0) return 0;
    return Math.round((academyProgress.completedLessons.length / academyLessons.length) * 100);
  }, [academyLessons.length, academyProgress.completedLessons.length]);

  const academyModuleCount = useMemo(
    () => new Set(academyLessons.map((lesson) => lesson.moduleTitle).filter(Boolean)).size,
    [academyLessons]
  );

  const academyProductCoverage = useMemo(() => {
    const codes = new Set();
    academyLessons.forEach((lesson) => {
      (lesson.products ?? []).forEach((product) => {
        if (product?.code) codes.add(product.code);
      });
    });
    return codes.size;
  }, [academyLessons]);

  const academyResume = useMemo(() => {
    const completed = new Set(academyProgress.completedLessons);
    const drafts = Object.values(academyProgress.lessonDrafts ?? {})
      .filter((draft) => draft?.lessonId && !completed.has(draft.lessonId))
      .sort((a, b) => String(b.updatedAt ?? '').localeCompare(String(a.updatedAt ?? '')));
    const preferredDraft = drafts.find((draft) => draft.lessonId === academyProgress.currentLessonId) ?? drafts[0];
    const lesson = academyPath.find((item) => item.id === preferredDraft?.lessonId);

    if (!lesson || !preferredDraft) return null;

    return {
      lesson,
      draft: preferredDraft,
    };
  }, [academyPath, academyProgress.completedLessons, academyProgress.currentLessonId, academyProgress.lessonDrafts]);

  const playSound = (type = 'tap') => {
    if (academySoundEnabled) {
      playAcademySound(type);
    }
  };

  const playFeedback = (type) => {
    playSound(type === 'complete' ? 'complete' : type === 'wrong' ? 'wrong' : 'correct');
    if (type === 'wrong') {
      Vibration.vibrate([0, 80, 45, 80]);
    } else if (type === 'complete') {
      Vibration.vibrate([0, 45, 35, 45, 35, 90]);
    } else {
      Vibration.vibrate(35);
    }
  };

  const animateCoach = (type) => {
    Animated.sequence([
      Animated.timing(coachScale, {
        toValue: type === 'wrong' ? 0.92 : 1.12,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(coachScale, {
        toValue: 1,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const animateFeedback = () => {
    feedbackScale.setValue(0);
    Animated.spring(feedbackScale, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();
  };

  const animateCompletion = () => {
    completionScale.setValue(0);
    Animated.spring(completionScale, {
      toValue: 1,
      friction: 4,
      tension: 90,
      useNativeDriver: true,
    }).start();
  };

  const startLesson = (lesson) => {
    if (!lesson.unlocked) {
      playSound('wrong');
      Alert.alert('Lição bloqueada', 'Complete a lição anterior para desbloquear esta etapa.');
      return;
    }

    const steps = getLessonSteps(lesson);
    const completed = academyProgress.completedLessons.includes(lesson.id);
    const savedDraft = !completed ? academyProgress.lessonDrafts?.[lesson.id] : null;
    const restoredStep = savedDraft ? clampStepIndex(savedDraft.activeStep, steps.length) : 0;
    const restoredStepId = steps[restoredStep]?.id;
    const restoredAnswer = restoredStepId ? savedDraft?.answers?.[restoredStepId] : null;
    const nextSelectedAnswer = restoredAnswer?.selectedAnswer ?? savedDraft?.selectedAnswer ?? null;
    const nextAnswerState = restoredAnswer?.answerState ?? savedDraft?.answerState ?? null;
    const nextLessonScore = savedDraft?.lessonScore ?? 0;

    playSound('open');
    setSelectedLesson(lesson);
    setActiveStep(restoredStep);
    setSelectedAnswer(nextSelectedAnswer);
    setAnswerState(nextAnswerState);
    setLessonScore(nextLessonScore);
    feedbackScale.setValue(0);
    completionScale.setValue(0);

    persistLessonDraft(lesson, {
      activeStep: restoredStep,
      stepId: restoredStepId ?? null,
      selectedAnswer: nextSelectedAnswer,
      answerState: nextAnswerState,
      lessonScore: nextLessonScore,
      answers: savedDraft?.answers ?? {},
      startedAt: savedDraft?.startedAt ?? new Date().toISOString(),
    });
  };

  const getLessonSteps = (lesson) => {
    if (!lesson) return [];

    const sections = (lesson.sections ?? []).map((section, index) => ({
      ...section,
      id: section.id ?? `${lesson.id}-section-${index}`,
      type: section.type ?? 'article',
    }));

    const tests = (lesson.tests ?? []).flatMap((test, testIndex) => [
      {
        id: `${test.id}-intro`,
        type: 'testIntro',
        title: test.title,
        objective: test.objective,
        count: test.questions?.length ?? 0,
        testIndex: testIndex + 1,
      },
      ...(test.questions ?? []).map((question, questionIndex) => ({
        ...question,
        id: `${test.id}-q-${questionIndex}`,
        type: 'question',
        testTitle: test.title,
      })),
    ]);

    const finalExam = [
      {
        id: `${lesson.id}-final-intro`,
        type: 'finalIntro',
        title: 'Prova final do módulo',
        objective: lesson.courseId === 'ingles'
          ? 'Revisar os blocos da lição em situações novas, sem traduzir palavra por palavra.'
          : 'Resolver casos mais integrados para provar domínio técnico antes de desbloquear o próximo módulo.',
        count: lesson.finalExam?.length ?? 0,
      },
      ...(lesson.finalExam ?? []).map((question, questionIndex) => ({
        ...question,
        id: `${lesson.id}-final-q-${questionIndex}`,
        type: 'question',
        testTitle: 'Prova final',
        finalExam: true,
      })),
    ];

    return [...sections, ...tests, ...finalExam];
  };

  const persistLessonDraft = async (lesson, draftUpdate, progressUpdate = {}) => {
    if (!lesson) return;

    const now = new Date().toISOString();
    const previousDraft = academyProgress.lessonDrafts?.[lesson.id] ?? {};
    const nextProgress = {
      ...academyProgress,
      ...progressUpdate,
      currentLessonId: progressUpdate.currentLessonId === undefined ? lesson.id : progressUpdate.currentLessonId,
      lastActivityAt: now,
      lessonDrafts: {
        ...(academyProgress.lessonDrafts ?? {}),
        [lesson.id]: {
          ...previousDraft,
          lessonId: lesson.id,
          updatedAt: now,
          ...draftUpdate,
        },
      },
    };

    await persistAcademyProgress(nextProgress);
  };

  const finishLesson = async () => {
    if (!selectedLesson) return;

    const today = getTodayKey();
    const steps = getLessonSteps(selectedLesson);
    const completedAt = new Date().toISOString();
    const alreadyCompleted = academyProgress.completedLessons.includes(selectedLesson.id);
    const completedLessons = alreadyCompleted
      ? academyProgress.completedLessons
      : [...academyProgress.completedLessons, selectedLesson.id];
    const streak = academyProgress.lastStudyDate === today
      ? academyProgress.streak
      : academyProgress.lastStudyDate === getYesterdayKey()
        ? academyProgress.streak + 1
        : 1;
    const nextProgress = {
      ...academyProgress,
      completedLessons,
      xp: academyProgress.xp + (alreadyCompleted ? 8 : selectedLesson.xp),
      streak,
      lastStudyDate: today,
      currentLessonId: null,
      lastActivityAt: completedAt,
      lessonDrafts: {
        ...(academyProgress.lessonDrafts ?? {}),
        [selectedLesson.id]: {
          ...(academyProgress.lessonDrafts?.[selectedLesson.id] ?? {}),
          lessonId: selectedLesson.id,
          activeStep: steps.length,
          stepId: null,
          selectedAnswer: null,
          answerState: null,
          lessonScore,
          completedAt,
          updatedAt: completedAt,
        },
      },
    };

    await persistAcademyProgress(nextProgress);
    playFeedback('complete');
    animateCompletion();
    setActiveStep(steps.length);
  };

  const handleContinueLesson = () => {
    if (!selectedLesson) return;

    const steps = getLessonSteps(selectedLesson);
    if (activeStep >= steps.length - 1) {
      finishLesson();
      return;
    }

    playSound('tap');
    const currentStep = steps[activeStep];
    const previousAnswers = academyProgress.lessonDrafts?.[selectedLesson.id]?.answers ?? {};
    const carriedAnswers = currentStep?.type === 'question' && selectedAnswer && answerState
      ? {
          ...previousAnswers,
          [currentStep.id]: {
            ...(previousAnswers[currentStep.id] ?? {}),
            selectedAnswer,
            answerState,
            correct: answerState === 'correct',
            answeredAt: previousAnswers[currentStep.id]?.answeredAt ?? new Date().toISOString(),
          },
        }
      : previousAnswers;
    const nextStep = activeStep + 1;
    const nextStepId = steps[nextStep]?.id ?? null;
    setActiveStep(nextStep);
    setSelectedAnswer(null);
    setAnswerState(null);
    feedbackScale.setValue(0);
    persistLessonDraft(selectedLesson, {
      activeStep: nextStep,
      stepId: nextStepId,
      selectedAnswer: null,
      answerState: null,
      lessonScore,
      answers: carriedAnswers,
    });
  };

  const handleAnswer = (choice) => {
    if (!selectedLesson || answerState) return;

    const step = getLessonSteps(selectedLesson)[activeStep];
    const correct = choice.code === step.answer;
    const nextAnswerState = correct ? 'correct' : 'wrong';
    const nextLessonScore = correct ? lessonScore + 1 : lessonScore;
    const previousAnswers = academyProgress.lessonDrafts?.[selectedLesson.id]?.answers ?? {};
    const nextAnswers = {
      ...previousAnswers,
      [step.id]: {
        selectedAnswer: choice.code,
        answerState: nextAnswerState,
        correct,
        answeredAt: new Date().toISOString(),
      },
    };

    setSelectedAnswer(choice.code);
    setAnswerState(nextAnswerState);
    setLessonScore(nextLessonScore);
    playFeedback(correct ? 'correct' : 'wrong');
    animateCoach(correct ? 'correct' : 'wrong');
    animateFeedback();
    persistLessonDraft(selectedLesson, {
      activeStep,
      stepId: step.id,
      selectedAnswer: choice.code,
      answerState: nextAnswerState,
      lessonScore: nextLessonScore,
      answers: nextAnswers,
    });
  };

  const renderIllustration = (kind, lessonColor) => {
    const icons = {
      layers: ['cube-outline', 'construct-outline', 'layers-outline'],
      risk: ['flask-outline', 'hammer-outline', 'warning-outline'],
      mining: ['hammer-outline', 'git-branch-outline', 'shield-outline'],
      floor: ['grid-outline', 'resize-outline', 'checkmark-done-outline'],
      waterproof: ['water-outline', 'rainy-outline', 'shield-checkmark-outline'],
      temperature: ['thermometer-outline', 'flame-outline', 'pulse-outline'],
      checklist: ['clipboard-outline', 'search-outline', 'document-text-outline'],
      chat: ['chatbubbles-outline', 'language-outline', 'happy-outline'],
      people: ['people-outline', 'person-outline', 'heart-outline'],
      routine: ['time-outline', 'sunny-outline', 'calendar-outline'],
      food: ['restaurant-outline', 'cafe-outline', 'pizza-outline'],
      work: ['briefcase-outline', 'construct-outline', 'hammer-outline'],
      travel: ['airplane-outline', 'map-outline', 'compass-outline'],
      question: ['help-circle-outline', 'chatbubble-ellipses-outline', 'bulb-outline'],
      chunks: ['extension-puzzle-outline', 'grid-outline', 'link-outline'],
    };
    const selectedIcons = icons[kind] ?? icons.checklist;

    return (
      <View style={styles.illustrationWrap}>
        {selectedIcons.map((icon, index) => (
          <View key={`${icon}-${index}`} style={[styles.illustrationNode, { borderColor: lessonColor + '55' }]}>
            <Ionicons name={icon} size={24} color={lessonColor} />
          </View>
        ))}
      </View>
    );
  };

  const renderStudyStep = (step, lesson) => {
    if (!step) return null;

    if (step.type === 'matrix') {
      return (
        <View style={styles.studyCard}>
          <Text style={styles.studyEyebrow}>{step.eyebrow}</Text>
          <Text style={styles.studyTitle}>{step.title}</Text>
          <Text style={styles.studyBody}>{step.body}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.matrixScroller}>
            <View style={styles.matrixTable}>
              <View style={[styles.matrixRow, styles.matrixHeader]}>
                <Text style={[styles.matrixCell, styles.matrixCodeCell, styles.matrixHeaderText]}>Código</Text>
                <Text style={[styles.matrixCell, styles.matrixNameCell, styles.matrixHeaderText]}>Função / evidência</Text>
                <Text style={[styles.matrixCell, styles.matrixSmallCell, styles.matrixHeaderText]}>Sólidos</Text>
                <Text style={[styles.matrixCell, styles.matrixSmallCell, styles.matrixHeaderText]}>Un.</Text>
                <Text style={[styles.matrixCell, styles.matrixSmallCell, styles.matrixHeaderText]}>PVP</Text>
                <Text style={[styles.matrixCell, styles.matrixSmallCell, styles.matrixHeaderText]}>Fonte</Text>
              </View>
              {(step.products ?? []).map((product) => (
                <View key={product.code} style={styles.matrixRow}>
                  <Text style={[styles.matrixCell, styles.matrixCodeCell, styles.matrixCodeText]}>{product.code}</Text>
                  <View style={[styles.matrixCell, styles.matrixNameCell]}>
                    <Text style={styles.matrixNameText}>{product.name}</Text>
                    <Text style={styles.matrixEvidenceText} numberOfLines={3}>{product.evidence}</Text>
                  </View>
                  <Text style={[styles.matrixCell, styles.matrixSmallCell]}>{product.solids}</Text>
                  <Text style={[styles.matrixCell, styles.matrixSmallCell]}>{product.unit}</Text>
                  <Text style={[styles.matrixCell, styles.matrixSmallCell]}>{product.pvp}</Text>
                  <Text style={[styles.matrixCell, styles.matrixSmallCell]}>{product.page ? `p.${product.page}` : 'cat.'}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      );
    }

    if (step.type === 'protocol') {
      return (
        <View style={styles.studyCard}>
          <Text style={styles.studyEyebrow}>{step.eyebrow}</Text>
          <Text style={styles.studyTitle}>{step.title}</Text>
          <Text style={styles.studyBody}>{step.body}</Text>
          <View style={styles.protocolList}>
            {(step.bullets ?? []).map((bullet, index) => (
              <View key={`${bullet}-${index}`} style={styles.protocolItem}>
                <View style={[styles.protocolNumber, { backgroundColor: lessonColorFor(lesson) }]}>
                  <Text style={styles.protocolNumberText}>{index + 1}</Text>
                </View>
                <Text style={styles.protocolText}>{bullet}</Text>
              </View>
            ))}
          </View>
        </View>
      );
    }

    if (step.type === 'diagram') {
      return (
        <View style={styles.studyCard}>
          <Text style={styles.studyEyebrow}>{step.eyebrow}</Text>
          <Text style={styles.studyTitle}>{step.title}</Text>
          <Text style={styles.studyBody}>{step.body}</Text>
          <View style={styles.diagramFlow}>
            {(step.nodes ?? []).map((node, index) => (
              <View key={`${node}-${index}`} style={styles.diagramItem}>
                <View style={[styles.diagramCircle, { backgroundColor: lessonColorFor(lesson) }]}>
                  <Text style={styles.diagramNumber}>{index + 1}</Text>
                </View>
                <Text style={styles.diagramLabel}>{node}</Text>
                {index < (step.nodes ?? []).length - 1 ? <View style={styles.diagramLine} /> : null}
              </View>
            ))}
          </View>
        </View>
      );
    }

    if (step.type === 'products') {
      return (
        <View style={styles.studyCard}>
          <Text style={styles.studyEyebrow}>{step.eyebrow}</Text>
          <Text style={styles.studyTitle}>{step.title}</Text>
          <Text style={styles.studyBody}>{step.body}</Text>
          <View style={styles.productStudyList}>
            {(step.products ?? []).map((product) => (
              <View key={product.code} style={styles.productStudyCard}>
                {product.image ? (
                  <Image source={{ uri: product.image }} style={styles.productStudyImage} resizeMode="cover" />
                ) : (
                  <View style={styles.productStudyFallback}>
                    <Ionicons name="cube-outline" size={22} color={colors.secondary} />
                  </View>
                )}
                <View style={styles.productStudyInfo}>
                  <Text style={styles.productStudyCode}>{product.code}</Text>
                  <Text style={styles.productStudyName}>{product.name}</Text>
                  <Text style={styles.productStudyNote}>{product.studyNote || product.description || 'Estude este produto pela ficha técnica e pela função no sistema.'}</Text>
                  <View style={styles.productStudyMeta}>
                    <Text style={styles.productStudyMetaText}>{product.family}</Text>
                    {product.solidContent ? <Text style={styles.productStudyMetaText}>{product.solidContent}</Text> : null}
                    {product.hasPrice ? <Text style={styles.productStudyMetaText}>PVP</Text> : null}
                    {product.hasTechnicalSheet ? <Text style={styles.productStudyMetaText}>Ficha</Text> : null}
                    {product.pricePage ? <Text style={styles.productStudyMetaText}>{`p.${product.pricePage}`}</Text> : null}
                    {product.mining ? <Text style={styles.productStudyMetaText}>Mineração</Text> : null}
                  </View>
                  {product.priceRows?.length ? (
                    <View style={styles.productStudyPrices}>
                      {product.priceRows.slice(0, 3).map((row, index) => (
                        <Text key={`${product.code}-${row.package}-${index}`} style={styles.productStudyPriceText}>
                          {`${row.package} ${product.unit || ''}: ${row.unitPrice || '-'} (${row.totalPrice || '-'})`}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                  {product.miningReferences?.length ? (
                    <Text style={styles.productStudyReference}>
                      {`PDF mineração: ${product.miningReferences.slice(0, 2).map((reference) => `p.${reference.page} ${reference.application}`).join(' | ')}`}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        </View>
      );
    }

    if (step.type === 'testIntro' || step.type === 'finalIntro') {
      const final = step.type === 'finalIntro';
      return (
        <View style={[styles.studyCard, final && styles.finalIntroCard]}>
          <View style={[styles.testBadge, { backgroundColor: final ? colors.accent : lessonColorFor(lesson) }]}>
            <Ionicons name={final ? 'trophy-outline' : 'fitness-outline'} size={28} color="#FFFFFF" />
          </View>
          <Text style={styles.studyEyebrow}>{final ? (lesson.courseId === 'ingles' ? 'Revisão dos blocos' : 'Avaliação robusta') : `Teste ${step.testIndex}`}</Text>
          <Text style={styles.studyTitle}>{step.title}</Text>
          <Text style={styles.studyBody}>{step.objective}</Text>
          <View style={styles.testStatsRow}>
            <View style={styles.testStatBox}>
              <Text style={styles.testStatValue}>{step.count}</Text>
              <Text style={styles.testStatLabel}>questões</Text>
            </View>
            <View style={styles.testStatBox}>
              <Text style={styles.testStatValue}>{final ? '80%' : 'treino'}</Text>
              <Text style={styles.testStatLabel}>{final ? 'meta' : 'modo'}</Text>
            </View>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.studyCard}>
        <Text style={styles.studyEyebrow}>{step.eyebrow}</Text>
        <Text style={styles.studyTitle}>{step.title}</Text>
        {renderIllustration(step.illustration, lessonColorFor(lesson))}
        <Text style={styles.studyBody}>{step.body}</Text>
        <View style={styles.studyBulletList}>
          {(step.bullets ?? []).map((bullet, index) => {
            // No curso de inglês, cada bloco vem como "frase em inglês — sentido".
            // O botão lê só a parte em inglês, antes do travessão.
            const englishChunk = lesson.courseId === 'ingles'
              ? String(bullet).split(' — ')[0]
              : '';
            return (
              <View key={`${bullet}-${index}`} style={styles.studyBulletRow}>
                <View style={[styles.studyBulletDot, { backgroundColor: lessonColorFor(lesson) }]} />
                <Text style={styles.studyBulletText}>{bullet}</Text>
                {englishChunk
                  ? renderPronunciationButton(englishChunk, { trusted: true })
                  : null}
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  const renderLessonModal = () => {
    const steps = getLessonSteps(selectedLesson);
    const currentStep = steps[activeStep];
    const complete = selectedLesson && activeStep >= steps.length;
    const questionTotal = steps.filter((step) => step.type === 'question').length;
    const scorePercent = questionTotal > 0 ? Math.round((lessonScore / questionTotal) * 100) : 0;
    const progress = selectedLesson ? Math.min(100, Math.round((activeStep / Math.max(steps.length, 1)) * 100)) : 0;

    return (
      <Modal
        visible={Boolean(selectedLesson)}
        animationType="slide"
        onRequestClose={closeLesson}
      >
        <SafeAreaView style={styles.lessonSafeArea} edges={['top', 'bottom']}>
          {selectedLesson ? (
            <View style={styles.lessonScreen}>
              <View style={styles.lessonTopBar}>
                <TouchableOpacity
                  style={styles.lessonClose}
                  onPress={closeLesson}
                >
                  <Ionicons name="close" size={22} color={colors.textSecondary} />
                </TouchableOpacity>
                <View style={styles.lessonProgressTrack}>
                  <View style={[styles.lessonProgressFill, { width: `${complete ? 100 : progress}%`, backgroundColor: lessonColorFor(selectedLesson) }]} />
                </View>
                <View style={styles.lessonXpPill}>
                  <Ionicons name="flash" size={14} color={colors.onAccent} />
                  <Text style={styles.lessonXpText}>{selectedLesson.xp}</Text>
                </View>
              </View>

              {complete ? (
                <View style={styles.completeWrap}>
                  <Animated.View style={[styles.completeBadge, { backgroundColor: lessonColorFor(selectedLesson), transform: [{ scale: completionScale }] }]}>
                    <Ionicons name="trophy-outline" size={54} color="#FFFFFF" />
                  </Animated.View>
                  <Text style={styles.completeTitle}>Lição concluída</Text>
                  <Text style={styles.completeText}>
                    {`Você acertou ${lessonScore} de ${questionTotal} perguntas (${scorePercent}%) e ganhou ${selectedLesson.completed ? 8 : selectedLesson.xp} XP.`}
                  </Text>
                  {(() => {
                    const answers = academyProgress.lessonDrafts?.[selectedLesson.id]?.answers ?? {};
                    const wrongSteps = steps.filter(
                      (step) => step.type === 'question' && answers[step.id] && !answers[step.id].correct
                    );
                    if (wrongSteps.length === 0) return null;
                    return (
                      <View style={styles.reviewBox}>
                        <Text style={styles.reviewTitle}>Para revisar</Text>
                        {wrongSteps.slice(0, 3).map((step) => {
                          if (selectedLesson.courseId !== 'ingles') {
                            return (
                              <Text key={step.id} style={styles.reviewText}>{`• ${step.prompt}`}</Text>
                            );
                          }
                          const correctChoice = (step.choices ?? [])
                            .find((choice) => choice.code === step.answer);
                          const quotedEnglish = extractQuotedEnglish(step.prompt);
                          return (
                            <View key={step.id} style={styles.reviewItem}>
                              <View style={styles.reviewRow}>
                                <Text style={[styles.reviewText, styles.reviewTextFlex]}>
                                  {`• ${step.prompt}`}
                                </Text>
                                {quotedEnglish ? renderPronunciationButton(quotedEnglish) : null}
                              </View>
                              {correctChoice ? (
                                <View style={styles.reviewRow}>
                                  <Text style={[styles.reviewAnswerText, styles.reviewTextFlex]}>
                                    {`Resposta: ${correctChoice.label}`}
                                  </Text>
                                  {renderPronunciationButton(correctChoice.label)}
                                </View>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    );
                  })()}
                  <Text style={[styles.completeResult, scorePercent >= 80 ? styles.completeResultStrong : styles.completeResultReview]}>
                    {scorePercent >= 80
                      ? (selectedLesson.courseId === 'ingles' ? 'Mandou bem! Blocos fixados nesta lição' : 'Domínio de especialista neste módulo')
                      : 'Boa revisão. Refaça para chegar a 80%+'}
                  </Text>
                  <TouchableOpacity
                    style={[styles.lessonPrimaryButton, { backgroundColor: lessonColorFor(selectedLesson) }]}
                    onPress={closeLesson}
                  >
                    <Text style={styles.lessonPrimaryButtonText}>Continuar trilha</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.coachRow}>
                    <Animated.View style={[styles.coachBubble, { transform: [{ scale: coachScale }] }]}>
                      <Ionicons name={selectedLesson.icon} size={32} color={lessonColorFor(selectedLesson)} />
                    </Animated.View>
                    <View style={styles.coachTextWrap}>
                      <Text style={styles.coachKicker}>{selectedCourse.coachName}</Text>
                      <Text style={styles.coachText}>{selectedLesson.title}</Text>
                    </View>
                  </View>

                  <ScrollView contentContainerStyle={styles.lessonContent} showsVerticalScrollIndicator={false}>
                    {currentStep?.type === 'question' ? (
                      <View style={styles.quizBlock}>
                        <View style={styles.quizPromptRow}>
                          <Text style={[styles.quizPrompt, styles.quizPromptFlex]}>
                            {currentStep?.prompt}
                          </Text>
                          {selectedLesson.courseId === 'ingles'
                            ? renderPronunciationButton(extractQuotedEnglish(currentStep?.prompt))
                            : null}
                        </View>
                        {currentStep?.testTitle ? (
                          <View style={[styles.quizSourcePill, currentStep.finalExam && styles.quizSourcePillFinal]}>
                            <Ionicons name={currentStep.finalExam ? 'trophy-outline' : 'fitness-outline'} size={13} color={currentStep.finalExam ? colors.onAccent : colors.secondary} />
                            <Text style={[styles.quizSourceText, currentStep.finalExam && styles.quizSourceTextFinal]}>{currentStep.testTitle}</Text>
                          </View>
                        ) : null}
                        <View style={styles.choiceList}>
                          {(currentStep?.choices ?? []).map((choice) => {
                            const chosen = selectedAnswer === choice.code;
                            const correct = answerState && choice.code === currentStep.answer;
                            const wrong = answerState === 'wrong' && chosen;
                            return (
                              <View
                                key={choice.code}
                                style={[
                                  styles.choiceButton,
                                  correct && styles.choiceButtonCorrect,
                                  wrong && styles.choiceButtonWrong,
                                ]}
                              >
                                <TouchableOpacity
                                  style={styles.choiceMain}
                                  onPress={() => handleAnswer(choice)}
                                  activeOpacity={0.82}
                                >
                                  <Text style={[
                                    styles.choiceCode,
                                    (correct || wrong) && styles.choiceTextOn,
                                  ]}>
                                    {choice.code}
                                  </Text>
                                  <Text style={[
                                    styles.choiceLabel,
                                    (correct || wrong) && styles.choiceTextOn,
                                  ]}>
                                    {choice.label}
                                  </Text>
                                  {correct ? <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" /> : null}
                                  {wrong ? <Ionicons name="close-circle" size={20} color="#FFFFFF" /> : null}
                                </TouchableOpacity>
                                {selectedLesson.courseId === 'ingles'
                                  ? renderPronunciationButton(choice.label, {
                                    onDark: Boolean(correct || wrong),
                                  })
                                  : null}
                              </View>
                            );
                          })}
                        </View>

                        {answerState ? (
                          <Animated.View
                            style={[
                              styles.feedbackBox,
                              answerState === 'correct' ? styles.feedbackCorrect : styles.feedbackWrong,
                              { transform: [{ scale: feedbackScale }] },
                            ]}
                          >
                            <Text style={styles.feedbackTitle}>
                              {answerState === 'correct' ? 'Boa! Resposta certa.' : 'Quase. Vamos fixar.'}
                            </Text>
                            <Text style={styles.feedbackText}>{currentStep?.explanation}</Text>
                            {selectedLesson.courseId === 'ingles' ? (() => {
                              const correctChoice = (currentStep?.choices ?? [])
                                .find((choice) => choice.code === currentStep?.answer);
                              if (!correctChoice || !isLikelyEnglishText(correctChoice.label)) return null;
                              return (
                                <View style={styles.feedbackSpeechRow}>
                                  <Text style={styles.feedbackSpeechText}>
                                    {`Ouvir: ${correctChoice.label}`}
                                  </Text>
                                  {renderPronunciationButton(correctChoice.label)}
                                </View>
                              );
                            })() : null}
                          </Animated.View>
                        ) : null}
                      </View>
                    ) : (
                      renderStudyStep(currentStep, selectedLesson)
                    )}
                  </ScrollView>

                  <View style={styles.lessonFooter}>
                    <TouchableOpacity
                      style={[
                        styles.lessonPrimaryButton,
                        { backgroundColor: lessonColorFor(selectedLesson) },
                        currentStep?.type === 'question' && !answerState && styles.lessonButtonDisabled,
                      ]}
                      disabled={currentStep?.type === 'question' && !answerState}
                      onPress={handleContinueLesson}
                    >
                      <Text style={styles.lessonPrimaryButtonText}>
                        {activeStep >= steps.length - 1 ? 'Concluir lição' : 'Continuar'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          ) : null}
        </SafeAreaView>
      </Modal>
    );
  };

  const renderAcademy = () => (
    <>
      <ScrollView style={styles.academyScroll} contentContainerStyle={styles.academyContent}>
        <View style={styles.academyHero}>
          <View style={styles.courseSelector}>
            {COURSES.map((course) => {
              const active = course.id === selectedCourseId;
              return (
                <TouchableOpacity
                  key={course.id}
                  style={[styles.courseCard, active && styles.courseCardActive]}
                  activeOpacity={0.86}
                  onPress={() => {
                    playSound('tap');
                    setSelectedCourseId(course.id);
                  }}
                >
                  <Ionicons name={course.icon} size={22} color="#FFFFFF" />
                  <Text style={styles.courseCardTitle}>{course.shortTitle}</Text>
                  <Text style={styles.courseCardMeta}>
                    {`${courseCompletionFor(course.id)}% · ${progressByCourse[course.id]?.xp ?? 0} XP`}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.academyHeroBody}>
            <View style={styles.academyHeroText}>
              <Text style={styles.academyTitle}>{selectedCourse.title}</Text>
              <Text style={styles.academySubtitle}>{selectedCourse.subtitle}</Text>
            </View>
            <Animated.View style={[styles.heroCoach, { transform: [{ scale: coachScale }] }]}>
              <Ionicons name={selectedCourse.icon} size={34} color="#FFFFFF" />
            </Animated.View>
          </View>

          <TouchableOpacity
            style={styles.soundToggle}
            activeOpacity={0.84}
            onPress={() => {
              const enabled = !academySoundEnabled;
              persistAcademySound(enabled);
              if (enabled) playAcademySound('open');
            }}
          >
            <Ionicons
              name={academySoundEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
              size={15}
              color="#FFFFFF"
            />
            <Text style={styles.soundToggleText}>{academySoundEnabled ? 'Som ativo' : 'Som off'}</Text>
          </TouchableOpacity>

          <View style={styles.academyStatsRow}>
            <View style={styles.academyStat}>
              <Text style={styles.academyStatValue}>{academyProgress.xp}</Text>
              <Text style={styles.academyStatLabel}>XP</Text>
            </View>
            <View style={styles.academyStat}>
              <Text style={styles.academyStatValue}>{academyProgress.streak}</Text>
              <Text style={styles.academyStatLabel}>dias</Text>
            </View>
            <View style={styles.academyStat}>
              <Text style={styles.academyStatValue}>{academyCompletion}%</Text>
              <Text style={styles.academyStatLabel}>curso</Text>
            </View>
            <View style={styles.academyStat}>
              <Text style={styles.academyStatValue}>
                {selectedCourseId === 'ingles' ? academyModuleCount : academyProductCoverage}
              </Text>
              <Text style={styles.academyStatLabel}>
                {selectedCourseId === 'ingles' ? 'módulos' : 'produtos'}
              </Text>
            </View>
          </View>

          {academyResume ? (
            <TouchableOpacity
              style={styles.resumeCard}
              activeOpacity={0.86}
              onPress={() => startLesson(academyResume.lesson)}
            >
              <View style={styles.resumeIcon}>
                <Ionicons name="play" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.resumeTextWrap}>
                <Text style={styles.resumeKicker}>Continuar de onde parou</Text>
                <Text style={styles.resumeTitle}>{academyResume.lesson.title}</Text>
                <Text style={styles.resumeMeta}>{`Etapa ${Number(academyResume.draft.activeStep ?? 0) + 1} salva automaticamente`}</Text>
              </View>
              <Ionicons name="chevron-forward-outline" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.pathHeader}>
          <Text style={styles.pathTitle}>Trilha de estudo</Text>
        </View>

        <View style={styles.pathWrap}>
          {academyPath.map((lesson, index) => {
            const alignRight = index % 2 === 1;
            const showModuleHeader = lesson.moduleTitle
              && lesson.moduleTitle !== academyPath[index - 1]?.moduleTitle;
            return (
              <React.Fragment key={lesson.id}>
              {showModuleHeader ? (
                <View style={styles.moduleHeader}>
                  <Ionicons name="flag-outline" size={16} color={colors.primary} />
                  <Text style={styles.moduleHeaderText}>
                    {`Módulo ${(lesson.moduleIndex ?? 0) + 1} · ${lesson.moduleTitle}`}
                  </Text>
                </View>
              ) : null}
              <View style={styles.pathItem}>
                {index < academyPath.length - 1 ? <View style={styles.pathLine} /> : null}
                <View style={[styles.lessonNodeRow, alignRight && styles.lessonNodeRowRight]}>
                  <TouchableOpacity
                    style={[
                      styles.lessonNode,
                      { backgroundColor: lesson.unlocked ? lessonColorFor(lesson) : colors.border },
                      lesson.completed && styles.lessonNodeDone,
                    ]}
                    activeOpacity={0.86}
                    onPress={() => startLesson(lesson)}
                  >
                    <Ionicons
                      name={lesson.completed ? 'checkmark' : lesson.unlocked ? lesson.icon : 'lock-closed-outline'}
                      size={28}
                      color="#FFFFFF"
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.lessonSummary, !lesson.unlocked && styles.lessonSummaryLocked]}
                    onPress={() => startLesson(lesson)}
                    activeOpacity={0.86}
                  >
                    <View style={styles.lessonSummaryTop}>
                      <Text style={styles.lessonSummaryTitle}>{lesson.title}</Text>
                      <View style={styles.lessonSummaryXp}>
                        <Ionicons name="flash" size={12} color={colors.onAccent} />
                        <Text style={styles.lessonSummaryXpText}>{lesson.completed ? 'rev.' : lesson.inProgress ? 'cont.' : `${lesson.xp} XP`}</Text>
                      </View>
                    </View>
                    <Text style={styles.lessonSummarySubtitle}>{lesson.subtitle}</Text>
                    <View style={styles.lessonSummaryMeta}>
                      {lesson.courseId === 'ingles' ? (
                        <Text style={styles.lessonSummaryMetaText}>
                          {`${(lesson.tests ?? []).reduce((total, test) => total + (test.questions?.length ?? 0), 0)} exercícios`}
                        </Text>
                      ) : (
                        <Text style={styles.lessonSummaryMetaText}>{`${(lesson.products ?? []).length} produtos`}</Text>
                      )}
                      <Text style={styles.lessonSummaryMetaText}>{`${(lesson.tests ?? []).length} testes`}</Text>
                      <Text style={styles.lessonSummaryMetaText}>
                        {lesson.courseId === 'ingles'
                          ? `${lesson.finalExam?.length ?? 0} de revisão`
                          : `${lesson.finalExam?.length ?? 0} questões finais`}
                      </Text>
                      {lesson.inProgress ? <Text style={styles.lessonSummaryMetaText}>em andamento</Text> : null}
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
              </React.Fragment>
            );
          })}
        </View>
      </ScrollView>
      {renderLessonModal()}
    </>
  );

  // A página de Cursos é só cursos: sem Explorar nem busca de produtos
  // (o Catálogo de Materiais/Peças fica no menu).
  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      {renderAcademy()}
    </SafeAreaView>
  );
}

const createStyles = (colors) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  academyScroll: {
    flex: 1,
  },
  academyContent: {
    paddingBottom: 28,
  },
  academyHero: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 16,
  },
  courseSelector: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  courseCard: {
    flex: 1,
    minHeight: 78,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.13)',
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 10,
    gap: 3,
  },
  courseCardActive: {
    backgroundColor: 'rgba(255,255,255,0.24)',
    borderColor: '#FFFFFF',
  },
  courseCardTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  courseCardMeta: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.76)',
  },
  academyHeroText: {
    flex: 1,
  },
  moduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    marginBottom: 10,
  },
  moduleHeaderText: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.text,
  },
  reviewBox: {
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
    padding: 12,
    marginTop: 14,
    gap: 5,
  },
  reviewTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: colors.text,
  },
  reviewText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
  },
  reviewItem: {
    gap: 4,
    paddingVertical: 4,
  },
  reviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewTextFlex: {
    flex: 1,
  },
  reviewAnswerText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '800',
    color: colors.text,
  },
  pronunciationButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary + '18',
    borderWidth: 1,
    borderColor: colors.primary + '55',
  },
  pronunciationButtonOnDark: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderColor: 'rgba(255,255,255,0.55)',
  },
  academyHeroBody: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  academyTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: '#FFFFFF',
    marginBottom: 5,
  },
  academySubtitle: {
    maxWidth: 260,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.78)',
  },
  soundToggle: {
    alignSelf: 'flex-start',
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    marginTop: 12,
  },
  soundToggleText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  heroCoach: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  academyStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  academyStat: {
    flex: 1,
    minHeight: 62,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.13)',
  },
  academyStatValue: {
    fontSize: 20,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  academyStatLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: 'rgba(255,255,255,0.72)',
    marginTop: 2,
  },
  resumeCard: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  resumeIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  resumeTextWrap: {
    flex: 1,
  },
  resumeKicker: {
    fontSize: 11,
    fontWeight: '900',
    color: 'rgba(255,255,255,0.72)',
    marginBottom: 2,
  },
  resumeTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  resumeMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.76)',
    marginTop: 2,
  },
  pathHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 8,
  },
  pathTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text,
  },
  pathWrap: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },
  pathItem: {
    minHeight: 126,
    position: 'relative',
  },
  pathLine: {
    position: 'absolute',
    left: 37,
    top: 58,
    bottom: -22,
    width: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  lessonNodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lessonNodeRowRight: {
    flexDirection: 'row-reverse',
  },
  lessonNode: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 7,
    elevation: 4,
  },
  lessonNodeDone: {
    borderColor: colors.accent,
  },
  lessonSummary: {
    flex: 1,
    minHeight: 92,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    padding: 12,
  },
  lessonSummaryLocked: {
    opacity: 0.56,
  },
  lessonSummaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  lessonSummaryTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '900',
    color: colors.text,
  },
  lessonSummaryXp: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    backgroundColor: colors.accent + '30',
    paddingHorizontal: 8,
  },
  lessonSummaryXpText: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.onAccent,
  },
  lessonSummarySubtitle: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: 5,
  },
  lessonSummaryMeta: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  lessonSummaryMetaText: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.secondary,
  },
  lessonSafeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  lessonScreen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  lessonTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  lessonClose: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  lessonProgressTrack: {
    flex: 1,
    height: 14,
    borderRadius: 7,
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  lessonProgressFill: {
    height: '100%',
    borderRadius: 7,
  },
  lessonXpPill: {
    minWidth: 52,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 8,
    backgroundColor: colors.accent + '30',
  },
  lessonXpText: {
    fontSize: 12,
    fontWeight: '900',
    color: colors.onAccent,
  },
  coachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 18,
  },
  coachBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  coachTextWrap: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
    padding: 12,
  },
  coachKicker: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.secondary,
    marginBottom: 2,
  },
  coachText: {
    fontSize: 16,
    fontWeight: '900',
    color: colors.text,
  },
  lessonContent: {
    padding: 18,
    paddingBottom: 28,
  },
  studyCard: {
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    padding: 18,
  },
  studyEyebrow: {
    fontSize: 12,
    fontWeight: '900',
    color: colors.secondary,
    marginBottom: 8,
  },
  studyTitle: {
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '900',
    color: colors.text,
  },
  studyBody: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
    marginTop: 12,
  },
  illustrationWrap: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 16,
  },
  illustrationNode: {
    flex: 1,
    minHeight: 74,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  studyBulletList: {
    gap: 10,
    marginTop: 16,
  },
  studyBulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  studyBulletDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  studyBulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
    fontWeight: '700',
  },
  matrixScroller: {
    marginTop: 16,
  },
  matrixTable: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    overflow: 'hidden',
    minWidth: 760,
  },
  matrixRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  matrixHeader: {
    borderTopWidth: 0,
    backgroundColor: colors.primary,
  },
  matrixCell: {
    paddingHorizontal: 9,
    paddingVertical: 10,
    fontSize: 12,
    color: colors.text,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  matrixHeaderText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  matrixCodeCell: {
    width: 92,
  },
  matrixNameCell: {
    width: 340,
  },
  matrixSmallCell: {
    width: 82,
    textAlign: 'center',
    fontWeight: '800',
  },
  matrixCodeText: {
    color: colors.secondary,
    fontWeight: '900',
  },
  matrixNameText: {
    fontSize: 12,
    fontWeight: '900',
    color: colors.text,
  },
  matrixEvidenceText: {
    fontSize: 11,
    lineHeight: 15,
    color: colors.textSecondary,
    marginTop: 4,
  },
  protocolList: {
    marginTop: 16,
    gap: 10,
  },
  protocolItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
    padding: 10,
  },
  protocolNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  protocolNumberText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  protocolText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
    fontWeight: '700',
  },
  diagramFlow: {
    marginTop: 18,
    gap: 8,
  },
  diagramItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 42,
    position: 'relative',
  },
  diagramCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  diagramNumber: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  diagramLabel: {
    flex: 1,
    fontSize: 14,
    color: colors.text,
    fontWeight: '800',
  },
  diagramLine: {
    position: 'absolute',
    left: 16,
    top: 34,
    bottom: -12,
    width: 2,
    backgroundColor: colors.border,
  },
  productStudyList: {
    marginTop: 16,
    gap: 12,
  },
  productStudyCard: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.background,
    padding: 10,
  },
  productStudyImage: {
    width: 58,
    height: 58,
    borderRadius: 8,
    backgroundColor: colors.surface,
  },
  productStudyFallback: {
    width: 58,
    height: 58,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondary + '14',
  },
  productStudyInfo: {
    flex: 1,
    minWidth: 0,
  },
  productStudyCode: {
    fontSize: 12,
    color: colors.secondary,
    fontWeight: '900',
  },
  productStudyName: {
    fontSize: 14,
    color: colors.text,
    fontWeight: '900',
    marginTop: 2,
  },
  productStudyNote: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    marginTop: 5,
  },
  productStudyMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  productStudyMetaText: {
    fontSize: 10,
    color: colors.secondary,
    fontWeight: '900',
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  productStudyPrices: {
    marginTop: 8,
    gap: 3,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 7,
  },
  productStudyPriceText: {
    fontSize: 11,
    color: colors.text,
    fontWeight: '700',
  },
  productStudyReference: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.secondary,
    fontWeight: '800',
    marginTop: 7,
  },
  finalIntroCard: {
    borderColor: colors.accent,
  },
  testBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  testStatsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  testStatBox: {
    flex: 1,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  testStatValue: {
    fontSize: 18,
    fontWeight: '900',
    color: colors.text,
  },
  testStatLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.textSecondary,
    marginTop: 2,
  },
  quizBlock: {
    gap: 14,
  },
  quizPrompt: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '900',
    color: colors.text,
  },
  quizPromptRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  quizPromptFlex: {
    flex: 1,
  },
  quizSourcePill: {
    alignSelf: 'flex-start',
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 8,
    backgroundColor: colors.secondary + '18',
    paddingHorizontal: 10,
  },
  quizSourcePillFinal: {
    backgroundColor: colors.accent + '30',
  },
  quizSourceText: {
    fontSize: 11,
    fontWeight: '900',
    color: colors.secondary,
  },
  quizSourceTextFinal: {
    color: colors.onAccent,
  },
  choiceList: {
    gap: 10,
  },
  choiceButton: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  choiceButtonCorrect: {
    backgroundColor: '#58CC02',
    borderColor: '#58CC02',
  },
  choiceButtonWrong: {
    backgroundColor: '#FF4B4B',
    borderColor: '#FF4B4B',
  },
  choiceMain: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  choiceCode: {
    width: 24,
    fontSize: 13,
    fontWeight: '900',
    color: colors.secondary,
  },
  choiceLabel: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: colors.text,
  },
  choiceTextOn: {
    color: '#FFFFFF',
  },
  feedbackBox: {
    borderRadius: 8,
    padding: 14,
  },
  feedbackCorrect: {
    backgroundColor: '#58CC0220',
    borderWidth: 1,
    borderColor: '#58CC02',
  },
  feedbackWrong: {
    backgroundColor: '#FF4B4B18',
    borderWidth: 1,
    borderColor: '#FF4B4B',
  },
  feedbackTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: colors.text,
    marginBottom: 4,
  },
  feedbackText: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  feedbackSpeechRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  feedbackSpeechText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '800',
    color: colors.text,
  },
  lessonFooter: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  lessonPrimaryButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    paddingHorizontal: 14,
  },
  lessonButtonDisabled: {
    opacity: 0.48,
  },
  lessonPrimaryButtonText: {
    fontSize: 15,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  completeWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 14,
  },
  completeBadge: {
    width: 116,
    height: 116,
    borderRadius: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 6,
    borderColor: colors.accent,
  },
  completeTitle: {
    fontSize: 25,
    fontWeight: '900',
    color: colors.text,
    textAlign: 'center',
  },
  completeText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 8,
  },
  completeResult: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '900',
    textAlign: 'center',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  completeResultStrong: {
    color: colors.success,
    backgroundColor: colors.success + '18',
  },
  completeResultReview: {
    color: colors.warning,
    backgroundColor: colors.warning + '18',
  },
});
