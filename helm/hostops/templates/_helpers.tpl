{{- define "hostops.labels" -}}
app.kubernetes.io/part-of: smart-hostel
app.kubernetes.io/managed-by: {{ .Release.Service }}
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end -}}
