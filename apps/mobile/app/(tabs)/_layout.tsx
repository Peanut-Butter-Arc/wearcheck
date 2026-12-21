import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Theme } from "@/constants/theme";

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(10, insets.bottom);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Theme.ink,
        tabBarInactiveTintColor: Theme.inkMuted,
        tabBarStyle: {
          backgroundColor: Theme.surface,
          borderTopColor: Theme.border,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        headerStyle: {
          backgroundColor: Theme.bg,
        },
        headerTitleStyle: {
          color: Theme.ink,
          fontWeight: "700",
          fontSize: 18,
        },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "WearCheck",
          headerTitle: "WearCheck",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "scan" : "scan-outline"}
              size={22}
              color={typeof color === "string" ? color : Theme.inkMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="closet"
        options={{
          title: "Closet",
          headerTitle: "My Digital Closet",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "shirt" : "shirt-outline"}
              size={22}
              color={typeof color === "string" ? color : Theme.inkMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="decisions"
        options={{
          title: "Decisions",
          headerTitle: "Shopping & Savings",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "bookmark" : "bookmark-outline"}
              size={22}
              color={typeof color === "string" ? color : Theme.inkMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          headerTitle: "Profile & Consent",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person-circle" : "person-circle-outline"}
              size={23}
              color={typeof color === "string" ? color : Theme.inkMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}
