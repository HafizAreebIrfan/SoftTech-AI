import viewStyles from "../../../styles/apploading.presentation.module.css";
import { useThemeStore } from "../../../hooks";


export default function AppLoading() {
    const { colors } = useThemeStore();
    return (
        <div className={["min-h-screen flex items-center justify-center", viewStyles.surface1].filter(Boolean).join(" ")} >
            <div className="text-center space-y-2">
            <div className={["text-lg font-semibold", viewStyles.text2].filter(Boolean).join(" ")} >Loading App</div>
            </div>
        </div>
    );
}