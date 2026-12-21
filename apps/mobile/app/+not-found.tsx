import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Theme } from "@/constants/theme";

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Page not found" }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen does not exist.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Back to WearCheck</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: Theme.bg,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: Theme.ink,
  },
  link: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: Theme.ink,
  },
  linkText: {
    fontSize: 14,
    fontWeight: "700",
    color: Theme.accentText,
  },
});
